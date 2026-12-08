// Dữ liệu tin đọc từ ./data/*.json (do GitHub Actions cập nhật mỗi giờ).
// Bài đã lưu, lịch sử đọc, theo dõi thêm lưu trên chính thiết bị này.
let cache = null;
export let DEMO = false;

async function getJSON(path) {
  const r = await fetch(path, { cache: 'no-cache' });
  if (!r.ok) throw new Error(path + ' ' + r.status);
  return r.json();
}
async function data() {
  if (cache) return cache;
  try {
    const [digests, articles, meta] = await Promise.all([getJSON('./data/digests.json'), getJSON('./data/articles.json'), getJSON('./data/meta.json').catch(() => ({}))]);
    cache = { digests, articles, meta };
  } catch {
    DEMO = true;
    const d = await getJSON('./demo-data.json');
    cache = { digests: d.digests, articles: d.articles, meta: { follows: d.follows.map((f) => f.label) } };
  }
  return cache;
}

const LS = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('bt:' + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('bt:' + k, JSON.stringify(v)); } catch {} },
};

export async function meta() { return (await data()).meta || {}; }
export async function listDigests() { return (await data()).digests; }
export async function getArticles(ids) {
  const { articles } = await data();
  const saved = LS.get('savedArticles', {});
  return ids.map((id) => articles.find((a) => a.id === id) || saved[id]).filter(Boolean);
}
export async function getArticle(id) { return (await getArticles([id]))[0]; }
export async function allArticles() { return (await data()).articles; }

export async function search(term) {
  const t = term.trim().toLowerCase();
  if (!t) return [];
  return (await allArticles()).filter((a) => `${a.title_vi} ${a.title_orig} ${(a.keywords || []).join(' ')} ${a.summary_vi?.lead || ''}`.toLowerCase().includes(t));
}
export async function articlesForFollow(label) {
  const l = label.toLowerCase();
  return (await allArticles()).filter((a) => (a.follows || []).includes(label) || `${a.title_vi} ${a.title_orig} ${(a.keywords || []).join(' ')}`.toLowerCase().includes(l));
}

// Hành vi đọc (giữ 60 ngày gần nhất)
export async function logEvent(article_id, action, value = 0) {
  const cutoff = Date.now() - 60 * 86400e3;
  const ev = LS.get('events', []).filter((e) => Date.parse(e.ts) > cutoff);
  ev.push({ article_id, action, value, ts: new Date().toISOString() });
  LS.set('events', ev.slice(-3000));
}
export async function recentEvents() { return LS.get('events', []); }

// Bài đã lưu: giữ nguyên nội dung trên máy để không mất khi tin cũ bị dọn
export async function listSaved() { return Object.values(LS.get('savedArticles', {})).sort((a, b) => (b._saved_at || '').localeCompare(a._saved_at || '')); }
export async function savedIds() { return new Set(Object.keys(LS.get('savedArticles', {}))); }
export async function setSaved(id, on) {
  const s = LS.get('savedArticles', {});
  if (on) { const a = await getArticle(id); if (a) s[id] = { ...a, _saved_at: new Date().toISOString() }; }
  else delete s[id];
  LS.set('savedArticles', s);
  await logEvent(id, on ? 'save' : 'unsave');
}

// Theo dõi: danh sách cố định trên máy chủ + danh sách thêm trên máy này
export async function listFollows() {
  const server = ((await meta()).follows || []).map((label) => ({ id: 's:' + label, label, server: true }));
  return [...server, ...LS.get('follows', [])];
}
export async function addFollow(label) { const f = LS.get('follows', []); if (!f.some((x) => x.label.toLowerCase() === label.toLowerCase())) f.push({ id: 'l:' + Date.now(), label }); LS.set('follows', f); }
export async function removeFollow(id) { LS.set('follows', LS.get('follows', []).filter((f) => f.id !== id)); }

export async function listMuted() { return LS.get('muted', []); }
export async function muteKeyword(k, on = true) { const m = new Set(LS.get('muted', [])); on ? m.add(k) : m.delete(k); LS.set('muted', [...m]); }

export const ntfyTopic = () => (window.APP_CONFIG || {}).ntfyTopic;

// 👍/👎 trên từng tin: {id: 1 | -1}
export async function getVotes() { return LS.get('votes', {}); }
export async function setVote(id, v) {
  const m = LS.get('votes', {});
  if (v) m[id] = v; else delete m[id];
  LS.set('votes', m);
  // lưu kèm từ khóa + chủ đề để vẫn học được khi tin cũ đã bị dọn
  const a = await getArticle(id);
  if (a) { const meta = LS.get('voteMeta', {}); meta[id] = { topic: a.topic, keywords: a.keywords || [], ts: new Date().toISOString() }; LS.set('voteMeta', meta); }
  await logEvent(id, v > 0 ? 'like' : v < 0 ? 'dislike' : 'unvote');
}
export async function getVoteMeta() { return LS.get('voteMeta', {}); }
