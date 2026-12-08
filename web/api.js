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

// ---------- Bộ não tri thức: bài đã đọc → nhánh kiến thức, khái niệm, bài học (lưu trên thiết bị) ----------
const BRANCH_OF_TOPIC = { 'kinh-te': 'Kinh tế vĩ mô', 'chinh-tri': 'Chính trị & địa chính trị', 'kinh-doanh': 'Chiến lược kinh doanh', 'the-thao': 'Ngành thể thao', 'cong-nghe': 'Công nghệ & AI', 'doi-song': 'Xã hội & lối sống' };
export function knowledgeOf(a) {
  const k = a.knowledge || {};
  return { branch: k.branch || BRANCH_OF_TOPIC[a.topic] || 'Xã hội & lối sống', concepts: (k.concepts && k.concepts.length ? k.concepts : (a.keywords || []).slice(0, 4)).map((c) => String(c).toLowerCase()) };
}
export function getBrain() { return LS.get('brain', {}); }
export function inBrain(id) { return !!getBrain()[id]; }
export function addToBrain(a) {
  const b = getBrain();
  const k = knowledgeOf(a);
  const prev = b[a.id];
  b[a.id] = {
    id: a.id, title_vi: a.title_vi || a.title_orig, title_en: a.title_en || a.title_orig, url: a.url, source: a.source, topic: a.topic,
    branch: k.branch, concepts: k.concepts,
    lessons_vi: a.summary_vi?.lessons || [], lessons_en: a.summary_en?.lessons || [],
    what_vi: a.summary_vi?.what || a.summary_vi?.lead || '',
    read_at: prev?.read_at || new Date().toISOString(), v: a.v || 1,
  };
  if (prev?.note) b[a.id].note = prev.note;
  // bài được nâng cấp sau khi đã đọc: giữ bài học mới nhất
  LS.set('brain', b);
  return b[a.id];
}
export function removeFromBrain(id) { const b = getBrain(); delete b[id]; LS.set('brain', b); }
export function setBrainNote(id, note) { const b = getBrain(); if (b[id]) { b[id].note = note; LS.set('brain', b); } }
export function exportBrain() { return JSON.stringify({ app: 'app-news', version: 1, exported_at: new Date().toISOString(), brain: getBrain(), saved: LS.get('savedArticles', {}) }); }
export function importBrain(text) {
  const d = JSON.parse(text);
  if (!d || typeof d.brain !== 'object') throw new Error('Tệp không đúng định dạng');
  LS.set('brain', { ...getBrain(), ...d.brain });
  if (d.saved) LS.set('savedArticles', { ...LS.get('savedArticles', {}), ...d.saved });
  return Object.keys(d.brain).length;
}
// Đồ thị: nhánh ↔ khái niệm ↔ bài; khái niệm nối nhau khi xuất hiện cùng một bài
export function brainGraph(lang = 'vi') {
  const items = Object.values(getBrain()).sort((a, b) => b.read_at.localeCompare(a.read_at));
  const branches = new Map(), concepts = new Map(), pairs = new Map();
  for (const it of items) {
    const br = branches.get(it.branch) || { name: it.branch, items: [], concepts: new Map() };
    br.items.push(it); branches.set(it.branch, br);
    for (const c of it.concepts) {
      const cn = concepts.get(c) || { name: c, items: [], branches: new Map() };
      cn.items.push(it); cn.branches.set(it.branch, (cn.branches.get(it.branch) || 0) + 1); concepts.set(c, cn);
      br.concepts.set(c, (br.concepts.get(c) || 0) + 1);
    }
    const cs = [...new Set(it.concepts)];
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) { const key = [cs[i], cs[j]].sort().join('|'); pairs.set(key, (pairs.get(key) || 0) + 1); }
  }
  const lessons = items.flatMap((it) => (lang === 'en' && it.lessons_en.length ? it.lessons_en : it.lessons_vi).map((text) => ({ text, item: it })));
  return { items, branches, concepts, pairs, lessons };
}

// ---------- Hỏi AI về bài viết ----------
// Trong khung xem của Claude: hỏi Claude. Trên web: dùng khóa Gemini miễn phí anh dán ở Cài đặt (chỉ lưu trên máy này).
export const geminiKey = () => LS.get('geminiKey', '');
export const setGeminiKey = (k) => LS.set('geminiKey', k.trim());
let sampler;
async function claudeSampler() {
  if (sampler !== undefined) return sampler;
  sampler = null;
  try { if (window.claude?.use) sampler = await Promise.race([window.claude.use('sample'), new Promise((r) => setTimeout(() => r(null), 4000))]); } catch { sampler = null; }
  return sampler;
}
export async function aiAvailable() { return !!(geminiKey() || (await claudeSampler())); }
export async function askAI(system, history, onText) {
  const key = geminiKey();
  if (key) {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: history.map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.content }] })), generationConfig: { temperature: 0.4 } }),
    });
    if (!res.ok) throw new Error(res.status === 400 || res.status === 403 ? 'Khóa Gemini không hợp lệ, anh kiểm tra lại ở Cài đặt' : res.status === 429 ? 'Hết lượt miễn phí trong phút này, thử lại sau ít giây' : 'Gemini lỗi ' + res.status);
    const d = await res.json();
    return d.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '(không có trả lời)';
  }
  const s = await claudeSampler();
  if (!s) throw new Error('NO_AI');
  const msgs = history.map((m, i) => ({ role: m.role, content: i === 0 ? system + '\n\n' + m.content : m.content }));
  const r = await s(msgs, { cache: false, modelTier: 'quick', onText: onText ? ({ text }) => onText(text) : undefined });
  return r.text;
}
export function chatHistory(id) { return LS.get('chat:' + id, []); }
export function saveChat(id, h) { LS.set('chat:' + id, h.slice(-20)); }
