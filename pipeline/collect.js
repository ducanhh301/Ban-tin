// Chạy mỗi giờ: thu thập → phân loại → gộp trùng → tóm tắt → cảnh báo tin nóng
import Parser from 'rss-parser';
import { SOURCES, followFeed } from './sources.js';
import { FOLLOWS, SITE_URL } from './config.js';
import { load, save } from './lib/store.js';
import { askJSON, aiCallCount } from './lib/ai.js';
import { notify } from './lib/notify.js';
import { hash, stripHtml, fetchArticleText, vnNow } from './lib/util.js';
import { classifyPrompt, summarizePrompt, normalizeSummary, normalizeKnowledge, normTopic, normImportance, findDuplicate, matchFollows, shouldAlert } from './lib/logic.js';

const MAX_NEW_PER_RUN = Number(process.env.MAX_NEW_PER_RUN || 120);
const MAX_SUMMARIES_PER_RUN = Number(process.env.MAX_SUMMARIES_PER_RUN || 16);
const MAX_AGE_HOURS = 36;
const KEEP_DAYS = 14;
const MAX_ARTICLES = 1200;
const UPGRADE_PER_RUN = Number(process.env.UPGRADE_PER_RUN || 6); // nâng cấp bài cũ sang bản tóm lược đủ cấu trúc
const parser = new Parser({ timeout: 15000, headers: { 'user-agent': 'Mozilla/5.0 (compatible; PersonalNewsDigest/1.0)' } });

async function fetchFeeds(feeds) {
  const items = [];
  const results = await Promise.allSettled(feeds.map((f) => withTimeout(parser.parseURL(f.url), 20000, f.name).then((feed) => ({ f, feed }))));
  results.forEach((r, i) => {
    if (r.status === 'rejected') return console.warn(`[rss] ${feeds[i].name}: ${r.reason?.message}`);
    const { f, feed } = r.value;
    for (const it of (feed.items || []).slice(0, 15)) {
      if (!it.link || !it.title) continue;
      const published = it.isoDate || it.pubDate;
      if (published && Date.now() - Date.parse(published) > MAX_AGE_HOURS * 3600e3) continue;
      let source = f.name, title = it.title.trim();
      if (/news\.google\.com/.test(f.url)) {
        const m = title.match(/^(.*) - ([^-]+)$/);
        if (m) { title = m[1].trim(); source = m[2].trim(); }
      }
      items.push({
        id: hash(it.link), url: it.link, source, title_orig: title,
        snippet: stripHtml(it.contentSnippet || it.content || it.summary || '').slice(0, 600),
        published_at: published ? new Date(published).toISOString() : null,
        follow: f.follow,
        vn: !!f.vn,
      });
    }
  });
  console.log(`[rss] ${feeds.length} nguồn → ${items.length} tin`);
  return items;
}

const withTimeout = (p, ms, label) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`quá ${ms / 1000}s: ${label}`)), ms))]);
const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

export async function collect() {
  const now = Date.now();
  let articles = load('articles', []).filter((a) => now - Date.parse(a.created_at) < KEEP_DAYS * 86400e3);
  const seen = load('seen', {});
  for (const [id, ts] of Object.entries(seen)) if (now - ts > 4 * 86400e3) delete seen[id];

  const feeds = [...SOURCES, ...FOLLOWS.map(followFeed)];
  const byId = new Map();
  for (const it of await fetchFeeds(feeds)) if (!byId.has(it.id) && !seen[it.id]) byId.set(it.id, it);
  const fresh = [...byId.values()].sort((a, b) => Date.parse(b.published_at || 0) - Date.parse(a.published_at || 0));
  // giữ chỗ cho tin Việt Nam để không bị tin quốc tế lấn hết
  const vnPick = fresh.filter((i) => i.vn).slice(0, Math.round(MAX_NEW_PER_RUN * 0.35));
  let items = [...vnPick, ...fresh.filter((i) => !vnPick.includes(i))].slice(0, MAX_NEW_PER_RUN);
  console.log(`[collect] ${items.length} tin mới`);

  const recent = articles.filter((a) => now - Date.parse(a.created_at) < 48 * 3600e3);
  const recentClusters = [...new Set(recent.map((r) => r.cluster).filter(Boolean))];

  // 1) Phân loại theo lô 40 tin
  const deadline = Date.now() + Number(process.env.AI_BUDGET_MIN || 12) * 60e3; // giới hạn thời gian mỗi lượt
  for (const batch of chunk(items, 40)) {
    if (Date.now() > deadline) { console.warn('[classify] hết thời gian, để lại cho lần sau'); break; }
    try {
      const res = await askJSON(classifyPrompt(batch, recentClusters));
      for (const r of res.items || []) {
        const it = batch[r.i];
        if (!it) continue;
        it.topic = normTopic(r.topic);
        it.importance = normImportance(r.importance);
        it.cluster = String(r.cluster || '').slice(0, 80);
        it.vn = it.vn || r.vn === true;
        it.keywords = (r.keywords || []).map((k) => String(k).toLowerCase().trim()).filter(Boolean).slice(0, 6);
      }
    } catch (e) {
      console.error('[classify] thất bại, để lại cho lần sau:', e.message);
    }
  }
  items = items.filter((i) => i.importance);
  console.log(`[classify] phân loại xong ${items.length} tin`);

  // 2) Gắn đối tượng theo dõi, gộp trùng, chọn tin cần tóm tắt
  const pool = [...recent];
  const toSummarize = [];
  for (const it of items.sort((a, b) => b.importance - a.importance)) {
    it.follows = [...new Set([...(it.follow ? [it.follow] : []), ...matchFollows(`${it.title_orig} ${it.keywords.join(' ')}`, FOLLOWS)])];
    const worth = it.importance >= 3 || it.follows.length;
    const dup = worth && findDuplicate(it, pool);
    if (dup) {
      // Gộp tin trùng: một mục, ghi thêm nguồn; tin chưa tóm tắt thì đưa nội dung nguồn khác cho AI tổng hợp
      dup.cluster_size = (dup.cluster_size || 1) + 1;
      dup.sources = [...(dup.sources || [{ name: dup.source, url: dup.url }]), { name: it.source, url: it.url }]
        .filter((x, k, arr) => arr.findIndex((y) => y.name === x.name) === k).slice(0, 8);
      if (toSummarize.includes(dup)) (dup.others ||= []).push({ source: it.source, title_orig: it.title_orig, snippet: it.snippet });
      seen[it.id] = now;
      continue;
    }
    if (!worth) { seen[it.id] = now; continue; }
    const vnCount = toSummarize.filter((x) => x.vn).length, intlCount = toSummarize.length - vnCount;
    const VN_SLOTS = Math.round(MAX_SUMMARIES_PER_RUN * 0.35);
    if (toSummarize.length >= MAX_SUMMARIES_PER_RUN) continue; // để lần sau
    if (!it.vn && intlCount >= MAX_SUMMARIES_PER_RUN - VN_SLOTS && items.some((x) => x.vn && x.importance >= 3 && !toSummarize.includes(x) && !seen[x.id])) continue; // chừa chỗ cho tin Việt Nam
    toSummarize.push(it);
    pool.push(it);
  }

  // 3) Tóm lược theo lô 3 bài (bài dài, đủ cấu trúc)
  await Promise.all(toSummarize.map(async (it) => { it.text = (await withTimeout(fetchArticleText(it.url), 15000, it.url).catch(() => '')) || it.snippet; }));
  const apply = (it, r) => Object.assign(it, {
    v: 2,
    cluster_size: it.cluster_size || 1,
    title_vi: String(r.title_vi || it.title_vi || it.title_orig).trim(),
    title_en: String(r.title_en || it.title_en || it.title_orig).trim(),
    summary_vi: normalizeSummary(r.vi),
    summary_en: normalizeSummary(r.en),
    knowledge: normalizeKnowledge(r.knowledge, it.topic),
  });
  const ready = [];
  for (const batch of chunk(toSummarize, 3)) {
    if (Date.now() > deadline) { console.warn('[summarize] hết thời gian, để lại cho lần sau'); break; }
    try {
      const res = await askJSON(summarizePrompt(batch));
      for (const r of res.items || []) {
        const it = batch[r.i];
        if (!it || ready.includes(it) || !r.vi) continue;
        apply(it, r);
        it.created_at = new Date().toISOString();
        delete it.text; delete it.follow; delete it.snippet; delete it.others;
        ready.push(it);
        seen[it.id] = now;
      }
    } catch (e) {
      console.error('[summarize] lỗi lô:', e.message);
    }
  }

  // 3b) Còn thời gian thì nâng cấp bài cũ (bản tóm tắt ngắn) sang bản đủ cấu trúc
  const old = articles.filter((a) => (a.v || 1) < 2).sort((a, b) => b.importance - a.importance || b.created_at.localeCompare(a.created_at)).slice(0, UPGRADE_PER_RUN);
  await Promise.all(old.map(async (a) => {
    const prev = a.summary_vi || {};
    const known = [prev.what || prev.lead, prev.why || prev.implication, ...(prev.details || prev.points || [])].filter(Boolean).join(' ');
    a.text = (await withTimeout(fetchArticleText(a.url), 15000, a.url).catch(() => '')) || known;
  }));
  let upgraded = 0;
  for (const batch of chunk(old, 3)) {
    if (Date.now() > deadline) break;
    try {
      const res = await askJSON(summarizePrompt(batch));
      for (const r of res.items || []) { const a = batch[r.i]; if (a && r.vi) { apply(a, r); upgraded++; } }
    } catch (e) { console.error('[upgrade] lỗi lô:', e.message); }
  }
  old.forEach((a) => delete a.text);
  if (upgraded) console.log(`[upgrade] nâng cấp ${upgraded} bài cũ`);

  articles = [...ready, ...articles].slice(0, MAX_ARTICLES);

  // 4) Cảnh báo tin nóng (khẩn cấp, hoặc quan trọng + khớp đối tượng theo dõi)
  const meta = load('meta', {});
  const today = vnNow().date;
  meta.alerts = (meta.alerts || []).filter((a) => a.date === today);
  for (const a of ready.sort((x, y) => y.importance - x.importance)) {
    if (!shouldAlert(a, [], { vnHour: vnNow().hour, alertsToday: meta.alerts.length })) continue;
    await notify({ title: (a.importance >= 5 ? 'Khẩn: ' : '') + a.title_vi, body: (a.summary_vi.lead || '').replace(/\*\*/g, ''), url: `${SITE_URL}#/a/${a.id}`, urgent: a.importance >= 5 });
    a.notified = true;
    meta.alerts.push({ date: today, id: a.id });
  }
  meta.updated_at = new Date().toISOString();
  meta.follows = FOLLOWS.map((f) => f.label);

  save('articles', articles);
  save('seen', seen);
  save('meta', meta);
  console.log(`[collect] ${ready.length} bài tóm tắt mới, tổng ${articles.length} bài, ${aiCallCount()} lượt AI`);
  return { ready: ready.length, total: articles.length };
}
