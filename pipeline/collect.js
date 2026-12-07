// Chạy mỗi giờ: thu thập → phân loại → gộp trùng → tóm tắt → cảnh báo
import Parser from 'rss-parser';
import { SOURCES, followFeed } from './sources.js';
import { db, q } from './lib/db.js';
import { askJSON, aiCallCount } from './lib/ai.js';
import { sendPush } from './lib/push.js';
import { hash, stripHtml, fetchArticleText, vnNow, vnDayStartUTC } from './lib/util.js';
import {
  classifyPrompt, summarizePrompt, normalizeSummary, normTopic, normImportance,
  findDuplicate, matchFollows, interestScores, topInterests, shouldAlert,
} from './lib/logic.js';

const MAX_NEW_PER_RUN = Number(process.env.MAX_NEW_PER_RUN || 120);
const MAX_SUMMARIES_PER_RUN = Number(process.env.MAX_SUMMARIES_PER_RUN || 16);
const MAX_AGE_HOURS = 36;
const parser = new Parser({ timeout: 15000, headers: { 'user-agent': 'Mozilla/5.0 (compatible; PersonalNewsDigest/1.0)' } });

async function fetchFeeds(feeds) {
  const items = [];
  const results = await Promise.allSettled(feeds.map((f) => parser.parseURL(f.url).then((feed) => ({ f, feed }))));
  results.forEach((r, i) => {
    if (r.status === 'rejected') return console.warn(`[rss] ${feeds[i].name}: ${r.reason?.message}`);
    const { f, feed } = r.value;
    for (const it of (feed.items || []).slice(0, 15)) {
      if (!it.link || !it.title) continue;
      const published = it.isoDate || it.pubDate;
      if (published && Date.now() - Date.parse(published) > MAX_AGE_HOURS * 3600e3) continue;
      // Google News: tiêu đề dạng "Tiêu đề - Tên báo"
      let source = f.name, title = it.title.trim();
      if (/news\.google\.com/.test(f.url)) {
        const m = title.match(/^(.*) - ([^-]+)$/);
        if (m) { title = m[1].trim(); source = f.follow ? m[2].trim() : `${m[2].trim()}`; }
      }
      items.push({
        id: hash(it.link),
        url: it.link,
        source,
        title_orig: title,
        snippet: stripHtml(it.contentSnippet || it.content || it.summary || '').slice(0, 600),
        published_at: published ? new Date(published).toISOString() : null,
        follow: f.follow,
      });
    }
  });
  console.log(`[rss] ${feeds.length} nguồn → ${items.length} tin`);
  return items;
}

function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

export async function collect() {
  const follows = await q(db.from('follows').select('label, query'));
  const feeds = [...SOURCES, ...follows.map(followFeed)];
  let items = await fetchFeeds(feeds);

  // Bỏ trùng trong lần chạy + đã có trong DB
  const byId = new Map();
  for (const it of items) if (!byId.has(it.id)) byId.set(it.id, it);
  items = [...byId.values()];
  const existing = new Set();
  for (const ids of chunk(items.map((i) => i.id), 200)) {
    (await q(db.from('articles').select('id').in('id', ids))).forEach((r) => existing.add(r.id));
  }
  items = items.filter((i) => !existing.has(i.id))
    .sort((a, b) => Date.parse(b.published_at || 0) - Date.parse(a.published_at || 0))
    .slice(0, MAX_NEW_PER_RUN);
  console.log(`[collect] ${items.length} tin mới`);
  if (!items.length) return { added: 0 };

  // Ngữ cảnh: tin 48h gần đây để gộp sự kiện
  const since = new Date(Date.now() - 48 * 3600e3).toISOString();
  const recent = await q(db.from('articles').select('id, title_orig, cluster, cluster_size, status').gte('created_at', since).eq('status', 'ready'));
  const recentClusters = [...new Set(recent.map((r) => r.cluster).filter(Boolean))];

  // 1) Phân loại theo lô 40 tin
  for (const batch of chunk(items, 40)) {
    try {
      const res = await askJSON(classifyPrompt(batch, recentClusters));
      for (const r of res.items || []) {
        const it = batch[r.i];
        if (!it) continue;
        it.topic = normTopic(r.topic);
        it.importance = normImportance(r.importance);
        it.cluster = String(r.cluster || '').slice(0, 80);
        it.keywords = (r.keywords || []).map((k) => String(k).toLowerCase().trim()).filter(Boolean).slice(0, 6);
      }
    } catch (e) {
      console.error('[classify] thất bại, để lại cho lần sau:', e.message);
    }
  }
  items = items.filter((i) => i.importance); // tin chưa phân loại được sẽ thử lại lần chạy sau

  // 2) Gắn đối tượng theo dõi + gộp trùng
  const pool = [...recent];
  const toSummarize = [];
  const rows = [];
  for (const it of items.sort((a, b) => b.importance - a.importance)) {
    it.follows = [...new Set([...(it.follow ? [it.follow] : []), ...matchFollows(`${it.title_orig} ${it.keywords.join(' ')}`, follows)])];
    const dup = findDuplicate(it, pool);
    const row = {
      id: it.id, url: it.url, source: it.source, title_orig: it.title_orig, snippet: it.snippet,
      published_at: it.published_at, topic: it.topic, importance: it.importance, cluster: it.cluster,
      keywords: it.keywords, follows: it.follows, status: 'skipped',
    };
    if (dup) {
      dup.cluster_size = (dup.cluster_size || 1) + 1;
      dup._bumped = true;
    } else if ((it.importance >= 3 || it.follows.length) && toSummarize.length < MAX_SUMMARIES_PER_RUN) {
      toSummarize.push(it);
      pool.push({ ...row, cluster_size: 1 });
    } else if (it.importance >= 3 || it.follows.length) {
      // vượt hạn mức lần này: không lưu, lần sau sẽ xử lý lại
      continue;
    }
    rows.push(row);
  }

  // 3) Tóm tắt theo lô 4 bài (có lấy thân bài để tóm tắt sát hơn)
  await Promise.all(toSummarize.map(async (it) => { it.text = (await fetchArticleText(it.url)) || it.snippet; }));
  const ready = [];
  for (const batch of chunk(toSummarize, 4)) {
    try {
      const res = await askJSON(summarizePrompt(batch));
      for (const r of res.items || []) {
        const it = batch[r.i];
        if (!it) continue;
        const row = rows.find((x) => x.id === it.id);
        Object.assign(row, {
          status: 'ready',
          title_vi: String(r.title_vi || it.title_orig).trim(),
          title_en: String(r.title_en || it.title_orig).trim(),
          summary_vi: normalizeSummary(r.vi),
          summary_en: normalizeSummary(r.en),
        });
        ready.push(row);
      }
    } catch (e) {
      console.error('[summarize] lỗi lô:', e.message);
    }
  }
  // Bài tóm tắt lỗi: không lưu để lần sau thử lại
  const failed = new Set(toSummarize.filter((it) => !ready.find((r) => r.id === it.id)).map((it) => it.id));
  const toInsert = rows.filter((r) => !failed.has(r.id));
  for (const part of chunk(toInsert, 100)) await q(db.from('articles').upsert(part));
  for (const r of pool.filter((p) => p._bumped && p.id && recent.includes(p))) {
    await db.from('articles').update({ cluster_size: r.cluster_size }).eq('id', r.id);
  }
  for (const r of ready) {
    const p = pool.find((x) => x.id === r.id);
    if (p?.cluster_size > 1) await db.from('articles').update({ cluster_size: p.cluster_size }).eq('id', r.id);
  }

  // 4) Cảnh báo tức thời theo hành vi
  await alerts(ready);
  console.log(`[collect] lưu ${toInsert.length} tin, ${ready.length} bài tóm tắt, ${aiCallCount()} lượt AI`);
  return { added: toInsert.length, ready: ready.length };
}

export async function loadInterests() {
  const since = new Date(Date.now() - 60 * 86400e3).toISOString();
  const events = await q(db.from('events').select('article_id, action, value, ts').gte('ts', since).limit(5000));
  const ids = [...new Set(events.map((e) => e.article_id).filter(Boolean))];
  const kw = new Map();
  for (const part of chunk(ids, 200)) {
    (await q(db.from('articles').select('id, keywords').in('id', part))).forEach((a) => kw.set(a.id, a.keywords || []));
  }
  const muted = (await q(db.from('muted_keywords').select('keyword'))).map((m) => m.keyword);
  return topInterests(interestScores(events, kw, muted));
}

async function alerts(ready) {
  if (!ready.length) return;
  const top = await loadInterests();
  const { hour } = vnNow();
  const sent = await q(db.from('notifications').select('id').eq('kind', 'alert').gte('ts', vnDayStartUTC().toISOString()));
  let alertsToday = sent.length;
  for (const a of ready.sort((x, y) => y.importance - x.importance)) {
    if (!shouldAlert(a, top, { vnHour: hour, alertsToday })) continue;
    const s = a.summary_vi;
    await sendPush(
      { title: (a.importance >= 5 ? '🔴 Khẩn: ' : '🔔 ') + a.title_vi, body: (s.lead || '').replace(/\*\*/g, ''), url: `./#/a/${a.id}` },
      { kind: 'alert', articleId: a.id }
    );
    await db.from('articles').update({ notified: true }).eq('id', a.id);
    alertsToday++;
  }
}
