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
  set: (k, v) => { try { localStorage.setItem('bt:' + k, JSON.stringify(v)); } catch {} touched(k); },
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
export function exportBrain() { return JSON.stringify({ app: 'app-news', version: 1, exported_at: new Date().toISOString(), brain: getBrain(), saved: LS.get('savedArticles', {}), analyses: LS.get('analyses', {}) }); }
export function importBrain(text) {
  const d = JSON.parse(text);
  if (!d || typeof d.brain !== 'object') throw new Error('Tệp không đúng định dạng');
  LS.set('brain', { ...getBrain(), ...d.brain });
  if (d.analyses) LS.set('analyses', { ...LS.get('analyses', {}), ...d.analyses });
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
// window.claude.use('sample') có thể trả lời chậm (tới hàng chục giây): khởi động sớm, chờ đủ lâu, không ghi nhớ kết quả rỗng
let samplerP = null, sampler = null;
function startSampler() { if (!samplerP && window.claude?.use) samplerP = Promise.resolve(window.claude.use('sample')).catch(() => null); return samplerP; }
startSampler();
export const inClaudeFrame = () => !!window.claude?.use || /claude\.ai|claudeusercontent/.test(location.hostname + document.referrer);
async function claudeSampler(waitMs = 25000) {
  if (sampler) return sampler;
  const p = startSampler();
  if (!p) return null;
  sampler = await Promise.race([p, new Promise((r) => setTimeout(() => r(null), waitMs))]);
  if (!sampler) samplerP = null; // lần sau thử lại
  return sampler;
}
export async function aiAvailable() { return !!((inClaudeFrame() && (await claudeSampler())) || geminiKey() || (await claudeSampler())); }
// Trong khung Claude: dùng Claude (khung chặn gọi ra Google). Bản web: Gemini, model chính lỗi/quá tải thì thử model dự phòng.
export async function aiSource() { return inClaudeFrame() && (await claudeSampler()) ? 'Claude' : geminiKey() ? 'Gemini' : (await claudeSampler()) ? 'Claude' : ''; }
async function askClaude(system, history, onText) {
  const s = await claudeSampler();
  if (!s) throw new Error('NO_AI');
  const msgs = history.map((m, i) => ({ role: m.role, content: i === 0 ? system + '\n\n' + m.content : m.content }));
  const r = await s(msgs, { cache: false, modelTier: 'quick', onText: onText ? ({ text }) => onText(text) : undefined });
  return r.text;
}
async function askGemini(system, history) {
  const key = geminiKey();
  let last = '';
  for (const model of ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-2.5-flash']) {
    let res;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: history.map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.content }] })), generationConfig: { temperature: 0.4 } }),
      });
    } catch { last = 'Không kết nối được Gemini (mạng hoặc trình duyệt chặn)'; continue; }
    if (res.ok) {
      const d = await res.json();
      const txt = d.candidates?.[0]?.content?.parts?.map((p) => p.text).filter(Boolean).join('');
      if (txt) return txt;
      last = 'Gemini không trả lời câu này'; continue;
    }
    const body = await res.text().catch(() => '');
    if ((res.status === 400 && /API_KEY|api key/i.test(body)) || res.status === 401 || res.status === 403) throw new Error('Khóa Gemini không hợp lệ, anh kiểm tra lại ở Cài đặt');
    last = res.status === 429 ? 'Hết lượt Gemini miễn phí, thử lại sau ít phút' : 'Gemini lỗi ' + res.status;
  }
  throw new Error(last || 'Lỗi gọi Gemini');
}
export async function askAI(system, history, onText) {
  if (inClaudeFrame() && (await claudeSampler())) return askClaude(system, history, onText);
  if (geminiKey()) {
    try { return await askGemini(system, history); }
    catch (e) { if (await claudeSampler()) return askClaude(system, history, onText); throw e; }
  }
  return askClaude(system, history, onText);
}
export function chatHistory(id) { return LS.get('chat:' + id, []); }
export function saveChat(id, h) { LS.set('chat:' + id, h.slice(-20)); }

// ---------- Phân tích tài liệu anh gửi (chữ, link, ảnh) → lưu trên máy + nối vào bộ não ----------
export const BRANCHES = ['Kinh tế vĩ mô', 'Tài chính & đầu tư', 'Chính trị & địa chính trị', 'Chiến lược kinh doanh', 'Marketing & thương hiệu', 'Bán lẻ & thương mại điện tử', 'Công nghệ & AI', 'Ngành thể thao', 'Sản phẩm & đổi mới', 'Lãnh đạo & quản trị', 'Xã hội & lối sống'];
export function listAnalyses() { return Object.values(LS.get('analyses', {})).sort((a, b) => b.created_at.localeCompare(a.created_at)); }
export function getAnalysis(id) { return LS.get('analyses', {})[id]; }
export function deleteAnalysis(id) { const m = LS.get('analyses', {}); delete m[id]; LS.set('analyses', m); removeFromBrain(id); }
function saveAnalysis(an) {
  const m = LS.get('analyses', {});
  m[an.id] = an;
  try { localStorage.setItem('bt:analyses', JSON.stringify(m)); }
  catch { delete an.thumb; m[an.id] = an; LS.set('analyses', m); } // hết chỗ thì bỏ ảnh thu nhỏ
  touched('analyses');
  const b = getBrain();
  b[an.id] = {
    id: an.id, kind: 'doc', title_vi: an.title, title_en: an.title, url: an.url || '', source: an.source || 'Tài liệu của tôi', topic: '',
    branch: BRANCHES.includes(an.branch) ? an.branch : 'Chiến lược kinh doanh', concepts: (an.concepts || []).map((c) => String(c).toLowerCase()).slice(0, 6),
    lessons_vi: an.lessons || [], lessons_en: [], what_vi: an.summary || '', read_at: an.created_at, v: 2,
  };
  LS.set('brain', b);
}

const ANALYZE_PROMPT = (input) => `Bạn là chuyên gia phân tích chiến lược, đồng hành cùng sự phát triển cá nhân của Đức Anh. Mọi bài học và lời khuyên phải theo góc nhìn phát triển cá nhân (kiến thức, kinh nghiệm, trải nghiệm, cơ hội, tư duy, con đường phát triển của bản thân), không viết cho doanh nghiệp hay công ty nào. Anh tư duy chiến lược, logic, dựa trên dữ liệu, hay phản biện, ghét nội dung sáo rỗng.
Nhiệm vụ: đọc tài liệu anh gửi (văn bản, đường link hoặc hình ảnh) và phân tích CHI TIẾT, CHUYÊN SÂU bằng tiếng Việt.
Trả về DUY NHẤT một JSON hợp lệ, không kèm chữ nào khác, đúng dạng:
{"title":"tiêu đề ngắn, rõ nội dung","source":"tác giả/nguồn nếu xác định được, không thì để trống","summary":"tóm tắt 3-4 câu: tài liệu nói gì, kết luận chính",
"context":"2-3 câu bối cảnh: tài liệu ra đời trong hoàn cảnh nào, vì sao đáng quan tâm",
"arguments":[{"point":"luận điểm chính","explain":"phân tích 2-4 câu: lập luận, bằng chứng, cơ chế nhân quả"}],
"knowledge":[{"term":"khái niệm/mô hình/kiến thức nền","explain":"giải thích dễ hiểu 1-3 câu, kèm ví dụ nếu có"}],
"data":["số liệu, dữ kiện đáng nhớ"],
"critique":{"strengths":["điểm mạnh của lập luận/dữ liệu"],"weaknesses":["điểm yếu, giả định chưa kiểm chứng, thiên lệch"],"reliability":"đánh giá độ tin cậy 1-2 câu"},
"lessons":["2-4 bài học phát triển cá nhân (kiến thức, kinh nghiệm, tư duy, cách ra quyết định), khái quát, dùng được ngoài bối cảnh tài liệu"],
"actions":[{"action":"việc cụ thể anh nên làm để phát triển bản thân (học gì, thử gì, rèn kỹ năng nào, nắm cơ hội nào)","how":"cách thực hiện 1-2 câu","metric":"dấu hiệu cho thấy anh đã tiến bộ"}],
"questions":["1-3 câu hỏi để anh tự suy ngẫm / kiểm chứng thêm"],
"branch":"<một trong: ${BRANCHES.join(' | ')}>","concepts":["3-5 khái niệm cốt lõi, tiếng Việt, chữ thường, tổng quát để nối với kiến thức khác"]}
Quy tắc: 3-6 arguments, 2-5 knowledge, 2-4 actions. Bọc từ khóa quan trọng trong **hai dấu sao**. Không bịa số liệu; phần nào là suy luận của bạn thì nói rõ. Nếu không đọc được nội dung link thì nói rõ trong summary.
--- TÀI LIỆU ---
${input}`;

function parseLoose(text) {
  const t = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```\s*$/, '').trim();
  const s = t.indexOf('{');
  try { return JSON.parse(t.slice(s, t.lastIndexOf('}') + 1)); } catch (e) {
    let d = 0, q = false, x = false;
    for (let i = s; i < t.length; i++) { const c = t[i]; if (q) { if (x) x = false; else if (c === '\\') x = true; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{') d++; else if (c === '}' && --d === 0) return JSON.parse(t.slice(s, i + 1)); }
    throw new Error('AI trả kết quả không đúng định dạng, anh thử lại');
  }
}
async function geminiParts(parts, { tools } = {}) {
  let lastErr;
  for (const model of ['gemini-flash-latest', 'gemini-flash-lite-latest']) {
    const body = { contents: [{ role: 'user', parts }], generationConfig: { temperature: 0.4 } };
    if (tools) body.tools = tools; else body.generationConfig.responseMimeType = 'application/json';
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': geminiKey() }, body: JSON.stringify(body) });
    if (res.ok) { const d = await res.json(); return d.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''; }
    lastErr = Object.assign(new Error(res.status === 400 || res.status === 403 ? 'Khóa Gemini không hợp lệ hoặc tài liệu không đọc được' : res.status === 429 ? 'Hết lượt miễn phí trong phút này, thử lại sau ít giây' : 'Gemini lỗi ' + res.status), { status: res.status });
    if (res.status === 400 && tools) throw lastErr;
  }
  throw lastErr;
}
// input: { text, url, images: [{ mime, b64, blob }] }
export async function analyzeDoc(input) {
  const desc = [input.url && `Đường link: ${input.url}`, input.text && `Nội dung anh dán:\n${input.text.slice(0, 60000)}`, input.images?.length && `Kèm ${input.images.length} hình ảnh (đọc chữ, biểu đồ, số liệu trong ảnh).`].filter(Boolean).join('\n\n');
  const prompt = ANALYZE_PROMPT(desc);
  let raw;
  if (geminiKey()) {
    const parts = [{ text: prompt }, ...(input.images || []).map((im) => ({ inline_data: { mime_type: im.mime, data: im.b64 } }))];
    try { raw = await geminiParts(parts, input.url ? { tools: [{ url_context: {} }] } : {}); }
    catch (e) { if (input.url && e.status === 400) raw = await geminiParts([{ text: prompt + '\n(Không mở được link: phân tích dựa trên phần còn lại và nói rõ điều đó.)' }, ...parts.slice(1)]); else throw e; }
  } else {
    const s = await claudeSampler();
    if (!s) throw new Error('NO_AI');
    if (input.url && !input.text && !input.images?.length) throw Object.assign(new Error('LINK_IN_CLAUDE'), { code: 'LINK_IN_CLAUDE' });
    const opts = { cache: false, modelTier: 'default' };
    if (input.images?.length) {
      let lim = null; try { lim = await s.limits(); } catch {}
      if (lim && lim.images === false) throw new Error('Khung xem này chưa cho gửi ảnh tới AI. Anh mở bản web ducanhh301.github.io/Ban-tin để phân tích ảnh.');
      opts.images = input.images.map((i) => i.blob);
    }
    raw = (await s(prompt, opts)).text;
  }
  if (!String(raw || '').trim()) throw new Error('AI không trả kết quả. Nếu là link, có thể trang chặn truy cập: anh dán nội dung hoặc ảnh chụp bài.');
  const r = parseLoose(raw);
  const an = {
    id: 'u' + Date.now().toString(36), created_at: new Date().toISOString(), url: input.url || '', input_kind: input.images?.length ? 'image' : input.url ? 'link' : 'text',
    excerpt: (input.text || '').slice(0, 1500), thumb: input.thumb || '',
    title: String(r.title || 'Tài liệu chưa đặt tên'), source: String(r.source || ''), summary: String(r.summary || ''), context: String(r.context || ''),
    arguments: (r.arguments || []).filter((x) => x && x.point), knowledge: (r.knowledge || []).filter((x) => x && x.term), data: r.data || [],
    critique: r.critique || {}, lessons: r.lessons || [], actions: (r.actions || []).filter((x) => x && x.action), questions: r.questions || [],
    branch: r.branch, concepts: r.concepts || [],
  };
  saveAnalysis(an);
  return an;
}

// ---------- Đồng bộ điện thoại ↔ PC qua một Gist bí mật trên GitHub của anh (0đ) ----------
// Gist bí mật: chỉ ai có link mới mở được, link không nằm ở đâu công khai. Nội dung mã hóa AES-GCM theo tài khoản GitHub,
// nên mỗi máy dùng mã (token) nào của cùng tài khoản cũng đọc được: không còn lỗi "mỗi máy một mã thì không đồng bộ".
const SYNC_KEYS = ['brain', 'savedArticles', 'analyses', 'events', 'votes', 'voteMeta', 'follows', 'muted', 'geminiKey'];
const SYNC_FILE = 'app-news-sync.json';
const raw = (k, d) => { try { return JSON.parse(localStorage.getItem('bt:' + k)) ?? d; } catch { return d; } };
const rawSet = (k, v) => { try { localStorage.setItem('bt:' + k, JSON.stringify(v)); } catch {} };
export const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new?name=App+news+sync&description=Dong+bo+du+lieu+App+news+giua+dien+thoai+va+PC&expires_in=none&gists=write';
export const syncToken = () => raw('ghToken', '');
export const syncPending = () => !!pushTimer;
export function flushSync() { if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; return syncNow().catch(() => {}); } }
export const syncInfo = () => raw('syncInfo', {});
let pushTimer = null;
let applying = false;
function touched(k) {
  if (applying || !SYNC_KEYS.includes(k)) return;
  const ts = raw('syncTs', {}); ts[k] = Date.now(); rawSet('syncTs', ts);
  if (syncEnabled()) { clearTimeout(pushTimer); pushTimer = setTimeout(() => { pushTimer = null; syncNow().catch(() => {}); }, 2500); }
}
async function cryptoKey(secret) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('app-news:' + secret));
  return crypto.subtle.importKey('raw', h, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function seal(token, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cryptoKey(token), new TextEncoder().encode(JSON.stringify(obj))));
  return JSON.stringify({ app: 'app-news', enc: 1, iv: b64(iv), data: b64(ct) });
}
async function unseal(secrets, text) {
  const w = JSON.parse(text);
  for (const sec of secrets) {
    try { const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(w.iv) }, await cryptoKey(sec), unb64(w.data)); return JSON.parse(new TextDecoder().decode(pt)); } catch {}
  }
  throw new Error('undecryptable');
}
async function accountSecret(token) {
  let id = raw('syncAcct', '');
  if (!id) { id = String((await gh(token, '/user')).id); rawSet('syncAcct', id); }
  return 'acct:' + id;
}
async function gh(token, path, opt = {}) {
  const r = await fetch('https://api.github.com' + path, { ...opt, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) }, cache: 'no-store' });
  if (r.status === 401 || r.status === 403) throw new Error('Mã GitHub không hợp lệ hoặc thiếu quyền Gists');
  if (!r.ok) throw new Error('GitHub ' + r.status);
  return r.json();
}
async function findGist(token) {
  const known = raw('syncGist', '');
  if (known) return known;
  for (let page = 1; page <= 5; page++) {
    const list = await gh(token, `/gists?per_page=100&page=${page}`);
    const g = list.find((x) => x.files && x.files[SYNC_FILE]);
    if (g) { rawSet('syncGist', g.id); return g.id; }
    if (list.length < 100) break;
  }
  return '';
}
function localSnapshot() {
  const ts = raw('syncTs', {});
  const keys = {};
  for (const k of SYNC_KEYS) {
    let v = raw(k, undefined);
    if (v === undefined) continue;
    if (k === 'analyses') v = Object.fromEntries(Object.entries(v).map(([id, a]) => { const { thumb, ...rest } = a; return [id, rest]; })); // ảnh thu nhỏ chỉ giữ trên máy
    keys[k] = { v, ts: ts[k] || 0 };
  }
  return keys;
}
// Gộp: mỗi mục lấy bản sửa sau cùng; lịch sử đọc thì cộng dồn từ cả hai máy.
function mergeInto(remote) {
  const ts = raw('syncTs', {});
  let changed = false;
  applying = true;
  try {
    for (const [k, r] of Object.entries(remote || {})) {
      if (!SYNC_KEYS.includes(k)) continue;
      if (k === 'events') {
        const loc = raw('events', []);
        const seen = new Set(loc.map((e) => e.ts + e.article_id + e.action));
        const add = (r.v || []).filter((e) => !seen.has(e.ts + e.article_id + e.action));
        if (add.length) { rawSet('events', [...loc, ...add].sort((a, b) => a.ts.localeCompare(b.ts)).slice(-3000)); changed = true; }
        ts.events = Math.max(ts.events || 0, r.ts || 0);
        continue;
      }
      if ((r.ts || 0) > (ts[k] || 0)) {
        let v = r.v;
        if (k === 'analyses') { const loc = raw('analyses', {}); v = Object.fromEntries(Object.entries(v || {}).map(([id, a]) => [id, loc[id]?.thumb ? { ...a, thumb: loc[id].thumb } : a])); }
        rawSet(k, v); ts[k] = r.ts; changed = true;
      }
    }
    rawSet('syncTs', ts);
  } finally { applying = false; }
  return changed;
}
// Lần đầu nối một máy: cộng gộp dữ liệu hai bên (không bên nào mất), rồi coi là bản mới nhất.
function unionInto(remote) {
  applying = true;
  try {
    const now = Date.now(); const ts = raw('syncTs', {});
    for (const k of SYNC_KEYS) {
      const r = remote[k]?.v; const l = raw(k, undefined);
      let v = l;
      if (k === 'events') { mergeInto({ events: remote.events || { v: [] } }); v = raw('events', []); }
      else if (r !== undefined && l === undefined) v = r;
      else if (r !== undefined && Array.isArray(l)) v = [...new Map([...r, ...l].map((x) => [typeof x === 'string' ? x : x.label || x.id, x])).values()];
      else if (r && typeof l === 'object' && l) v = k === 'analyses' ? Object.fromEntries(Object.entries({ ...r, ...l })) : { ...r, ...l };
      else if (k === 'geminiKey') v = l || r;
      if (v === undefined) continue;
      rawSet(k, v); ts[k] = now;
    }
    rawSet('syncTs', ts);
  } finally { applying = false; }
  return true;
}
let syncing = null;
// Kéo dữ liệu từ Gist về, gộp, rồi đẩy bản đã gộp lên. Trả về true nếu máy này nhận dữ liệu mới.
export function syncNow() {
  if (syncing) return syncing;
  syncing = (async () => {
    const token = syncToken();
    if (!token) return inClaude() ? syncClaude() : false;
    // bản trước mã hóa theo từng mã: gộp cộng dồn một lần để cứu dữ liệu của cả hai máy
    if (!raw('syncV2', false)) { rawSet('syncFirst', true); rawSet('syncV2', true); }
    const secret = await accountSecret(token);
    let gid = await findGist(token);
    let remote = {};
    if (gid) {
      let g;
      try { g = await gh(token, '/gists/' + gid); } catch (e) { if (String(e.message).includes('404')) { rawSet('syncGist', ''); gid = ''; } else throw e; }
      const f = g?.files?.[SYNC_FILE];
      if (f) {
        const text = f.truncated ? await (await fetch(f.raw_url, { cache: 'no-store' })).text() : f.content;
        try { remote = (await unseal([secret, token], text)).keys || {}; }
        catch { remote = {}; rawSet('syncFirst', true); } // không giải được (bản cũ của mã khác): giữ nguyên dữ liệu máy này, gộp rồi ghi bản mới
      }
    }
    const first = raw('syncFirst', false);
    const changed = first ? unionInto(remote) : mergeInto(remote);
    if (first) rawSet('syncFirst', false);
    const mine = localSnapshot();
    const differs = JSON.stringify(Object.fromEntries(Object.entries(mine).map(([k, x]) => [k, x.ts]))) !== JSON.stringify(Object.fromEntries(Object.entries(remote).filter(([k]) => mine[k]).map(([k, x]) => [k, x.ts])));
    if (!gid || differs) {
      const body = JSON.stringify({ description: 'App news – dữ liệu đồng bộ (đã mã hóa)', files: { [SYNC_FILE]: { content: await seal(secret, { v: 1, at: new Date().toISOString(), keys: mine }) } }, ...(gid ? {} : { public: false }) });
      const g = await gh(token, gid ? '/gists/' + gid : '/gists', { method: gid ? 'PATCH' : 'POST', body });
      if (!gid) rawSet('syncGist', g.id);
    }
    rawSet('syncInfo', { at: new Date().toISOString() });
    return changed;
  })().catch((e) => { rawSet('syncInfo', { ...syncInfo(), err: e.message || String(e), errAt: new Date().toISOString() }); throw e; }).finally(() => { syncing = null; });
  return syncing;
}
// Trong khung xem của Claude: đồng bộ qua kho dữ liệu riêng của tài khoản Claude (không cần mã gì).
// Mỗi mục một tài liệu {json, ts} trong data/users/<id>/sync; khóa Gemini không gửi lên.
export const inClaude = () => !!window.claude?.use;
export const syncEnabled = () => !!syncToken() || inClaude();
let dbP = null;
function claudeDb() {
  if (!dbP) dbP = (async () => {
    const t = (ms) => new Promise((r) => setTimeout(() => r(null), ms));
    const [db, user] = await Promise.all([Promise.race([window.claude.use('db'), t(20000)]), Promise.race([window.claude.use('user'), t(20000)])]);
    if (!db || !user) throw new Error('Kho dữ liệu của Claude chưa sẵn sàng (cần đăng nhập Claude)');
    return db.collection('data/users/' + (await user.id()) + '/lists/sync');
  })().catch((e) => { dbP = null; throw e; });
  return dbP;
}
async function syncClaude() {
  const col = await claudeDb();
  if (!raw('syncV2db', false)) { rawSet('syncFirst', true); rawSet('syncV2db', true); }
  const snap = await col.get();
  const remote = {};
  for (const d of snap.docs) { const x = d.data(); try { remote[x.k || d.id] = { v: JSON.parse(x.json), ts: x.ts || 0 }; } catch {} }
  delete remote.geminiKey;
  const first = raw('syncFirst', false);
  const changed = first ? unionInto(remote) : mergeInto(remote);
  if (first) rawSet('syncFirst', false);
  const mine = localSnapshot();
  for (const [k, x] of Object.entries(mine)) {
    if (k === 'geminiKey') continue;
    if (!remote[k] || remote[k].ts !== x.ts || (k === 'events' && (remote[k].v || []).length !== x.v.length)) await col.doc(k).set({ k, json: JSON.stringify(x.v), ts: x.ts });
  }
  rawSet('syncInfo', { at: new Date().toISOString(), via: 'claude' });
  return changed;
}
export async function setSyncToken(t) {
  rawSet('ghToken', t.trim()); rawSet('syncGist', ''); rawSet('syncInfo', {}); rawSet('syncFirst', true); rawSet('syncAcct', '');
  if (!t.trim()) return false;
  return syncNow();
}
