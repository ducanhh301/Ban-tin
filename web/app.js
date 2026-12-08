import * as api from './api.js';

const TOPICS = {
  'kinh-te': { vi: 'Kinh tế', en: 'Economy' },
  'chinh-tri': { vi: 'Chính trị', en: 'Politics' },
  'kinh-doanh': { vi: 'Kinh doanh', en: 'Business' },
  'the-thao': { vi: 'Thể thao', en: 'Sports' },
  'cong-nghe': { vi: 'Công nghệ & Xu hướng', en: 'Tech & Trends' },
  'doi-song': { vi: 'Đời sống', en: 'Life' },
};
const T = {
  vi: { morning: 'Bản tin sáng', evening: 'Bản tin tối', all: 'Tất cả', read: 'đã đọc', items: 'tin', what: 'Chuyện gì', why: 'Vì sao quan trọng với tôi', details: 'Chi tiết đáng nhớ', like: 'Hay', dislike: 'Không hợp', save: 'Lưu bài', saved: 'Đã lưu', notInt: 'Không quan tâm', original: 'Đọc bài gốc', sources: 'nguồn', back: 'Quay lại', important: 'Quan trọng', urgent: 'Khẩn', empty: 'Chưa có tin nào.', searchPh: 'Tìm tin, người, công ty…' },
  en: { morning: 'Morning brief', evening: 'Evening brief', all: 'All', read: 'read', items: 'stories', what: 'What happened', why: 'Why it matters to me', details: 'Key details', like: 'Useful', dislike: 'Not for me', save: 'Save', saved: 'Saved', notInt: 'Not interested', original: 'Read original', sources: 'sources', back: 'Back', important: 'Important', urgent: 'Urgent', empty: 'No stories yet.', searchPh: 'Search stories, people, companies…' },
};

const state = {
  lang: localStorage.getItem('lang') || 'vi',
  topic: 'all',
  readSet: new Set(),
  saved: new Set(),
  digests: [],
};
const $ = (s, el = document) => el.querySelector(s);
const view = $('#view');
const t = (k) => T[state.lang][k];

// ---------- tiện ích ----------
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hl = (s = '') => esc(s).replace(/\*\*(.+?)\*\*/g, '<mark>$1</mark>');
const plain = (s = '') => String(s).replace(/\*\*/g, '');
function summary(a) {
  const s = (state.lang === 'en' ? a.summary_en : a.summary_vi) || a.summary_vi || {};
  return { what: s.what || s.lead || '', why: s.why || s.implication || '', details: s.details || [...(s.points || []), ...(s.numbers || [])] };
}
const sourceNames = (a) => (a.sources || [{ name: a.source }]).map((x) => x.name);
const votesState = { map: {} };
const voteBtns = (id) => { const v = votesState.map[id] || 0; return `<span class="votes"><button class="vote up ${v > 0 ? 'on' : ''}" data-v="1" data-id="${id}" aria-label="${t('like')}">👍</button><button class="vote down ${v < 0 ? 'on' : ''}" data-v="-1" data-id="${id}" aria-label="${t('dislike')}">👎</button></span>`; };
async function onVote(btn) {
  const id = btn.dataset.id, v = Number(btn.dataset.v);
  const next = votesState.map[id] === v ? 0 : v;
  if (next) votesState.map[id] = next; else delete votesState.map[id];
  document.querySelectorAll(`.vote[data-id="${id}"]`).forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === next));
  await api.setVote(id, next);
  if (next) toast(next > 0 ? 'Đã ghi nhận: tin kiểu này sẽ lên đầu' : 'Đã ghi nhận: tin kiểu này sẽ xuống dưới');
}
// Điểm sở thích từ 👍/👎 + hành vi đọc: trong khoảng −1.5…+1.5, cộng vào mức quan trọng khi xếp tin
async function preferenceScorer() {
  const [events, muted, all, votes, vmeta] = await Promise.all([api.recentEvents(), api.listMuted(), api.allArticles(), api.getVotes(), api.getVoteMeta()]);
  const kwOf = new Map(all.map((a) => [a.id, a.keywords || []]));
  for (const [id, m] of Object.entries(vmeta)) if (!kwOf.has(id)) kwOf.set(id, m.keywords);
  const kw = new Map(interestScores(events.filter((e) => !['like', 'dislike', 'unvote'].includes(e.action)), kwOf, muted, true));
  const topic = {};
  for (const [id, v] of Object.entries(votes)) {
    const m = vmeta[id]; if (!m) continue;
    topic[m.topic] = (topic[m.topic] || 0) + v;
    for (const k of m.keywords) if (!muted.includes(k)) kw.set(k, (kw.get(k) || 0) + 5 * v);
  }
  const maxKw = Math.max(1, ...[...kw.values()].map(Math.abs));
  return (a) => {
    const k = (a.keywords || []).reduce((s, x) => s + (kw.get(x) || 0), 0) / maxKw;
    const tp = Math.tanh((topic[a.topic] || 0) / 3);
    return Math.max(-1.5, Math.min(1.5, 0.9 * Math.max(-1, Math.min(1, k)) + 0.9 * tp));
  };
}
const title = (a) => (state.lang === 'en' ? a.title_en : a.title_vi) || a.title_vi || a.title_orig;
function ago(iso) {
  if (!iso) return '';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (state.lang === 'en') return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
  return m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.round(m / 60)} giờ trước` : `${Math.round(m / 1440)} ngày trước`;
}
function digestLabel(d) {
  const [y, mo, day] = d.id.split('-');
  return `${d.edition === 'sang' ? t('morning') : t('evening')} · ${day}/${mo}`;
}
function importanceBadge(n) {
  if (n >= 5) return `<span class="imp imp5">${t('urgent')}</span>`;
  if (n >= 4) return `<span class="imp imp4">${t('important')}</span>`;
  return '';
}
const topicTag = (k) => `<span class="tag t-${k}">${esc(TOPICS[k]?.[state.lang] || k)}</span>`;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2200);
}

// ---------- trạng thái đã đọc ----------
async function loadReadState() {
  const ev = await api.recentEvents();
  const s = new Set();
  for (const e of ev) {
    if (e.action === 'open' || e.action === 'read') s.add(e.article_id);
    if (e.action === 'unread') s.delete(e.article_id);
  }
  state.readSet = s;
}
async function toggleRead(id, el) {
  const on = !state.readSet.has(id);
  on ? state.readSet.add(id) : state.readSet.delete(id);
  el.closest('.item')?.classList.toggle('done', on);
  updateProgress();
  await api.logEvent(id, on ? 'read' : 'unread');
}
function updateProgress() {
  const items = [...document.querySelectorAll('.item[data-id]')];
  const done = items.filter((i) => state.readSet.has(i.dataset.id)).length;
  const p = $('.progress');
  if (p) {
    $('.progress-bar i').style.width = items.length ? `${(done / items.length) * 100}%` : '0';
    p.querySelector('.progress-txt').textContent = `${done}/${items.length} ${t('read')}`;
  }
}

// ---------- thẻ tin ----------
function itemHTML(a, { check = true } = {}) {
  const s = summary(a);
  const done = state.readSet.has(a.id);
  return `<li class="item${done ? ' done' : ''}" data-id="${a.id}">
    ${check ? `<button class="check" aria-label="Đánh dấu đã đọc"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>` : ''}
    <a class="item-body" href="#/a/${a.id}">
      <div class="item-meta">${topicTag(a.topic)}${importanceBadge(a.importance)}${(a.follows || []).map((f) => `<span class="fol">@${esc(f)}</span>`).join('')}</div>
      <h3>${esc(title(a))}</h3>
      ${s.what ? `<p class="lead">${esc(plain(s.what))}</p>` : ''}
      <div class="src">${a.cluster_size > 1 ? `<b>${a.cluster_size} ${t('sources')}</b> · ${esc(sourceNames(a).slice(0, 3).join(', '))}` : esc(a.source)} · ${ago(a.published_at || a.created_at)}${state.saved.has(a.id) ? ' · ★' : ''}</div>
    </a>
    ${voteBtns(a.id)}
  </li>`;
}
function bindList(root) {
  root.querySelectorAll('.vote').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); onVote(b); }));
  root.querySelectorAll('.check').forEach((b) =>
    b.addEventListener('click', (e) => { e.preventDefault(); toggleRead(b.closest('.item').dataset.id, b); })
  );
}

// ---------- màn hình: bản tin ----------
async function renderDigest(id) {
  if (!state.digests.length) state.digests = await api.listDigests();
  const d = id ? state.digests.find((x) => x.id === id) : state.digests[0];
  if (!d) { view.innerHTML = `<div class="empty">${t('empty')}<br><small>Bản tin đầu tiên sẽ có lúc 10:00 hoặc 19:00.</small></div>`; return; }
  const arts = await api.getArticles(d.article_ids);
  const order = new Map(d.article_ids.map((x, i) => [x, i]));
  arts.sort((a, b) => order.get(a.id) - order.get(b.id));
  // Ưu tiên tin khớp sở thích đọc trên máy này (trong cùng mức quan trọng)
  const pref = await preferenceScorer();
  const score = new Map(arts.map((a) => [a.id, a.importance + pref(a)]));
  arts.sort((a, b) => (score.get(b.id) - score.get(a.id)) || (order.get(a.id) - order.get(b.id)));

  const counts = {};
  arts.forEach((a) => (counts[a.topic] = (counts[a.topic] || 0) + 1));
  const shown = state.topic === 'all' ? arts : arts.filter((a) => a.topic === state.topic);
  const important = arts.filter((a) => a.importance >= 4).length;

  view.innerHTML = `
    <section class="hero ${d.edition}">
      <div class="hero-top">
        <select id="edition" aria-label="Chọn bản tin">${state.digests.map((x) => `<option value="${x.id}" ${x.id === d.id ? 'selected' : ''}>${digestLabel(x)}</option>`).join('')}</select>
      </div>
      <div class="hero-stats"><b>${arts.length}</b> ${t('items')}${important ? ` · <b>${important}</b> ${t('important').toLowerCase()}` : ''}</div>
      <div class="progress"><div class="progress-bar"><i></i></div><span class="progress-txt"></span></div>
    </section>
    <div class="search"><input id="q" type="search" placeholder="${t('searchPh')}" /></div>
    <nav class="chips">
      <button class="chip ${state.topic === 'all' ? 'on' : ''}" data-topic="all">${t('all')} <small>${arts.length}</small></button>
      ${Object.keys(TOPICS).filter((k) => counts[k]).map((k) => `<button class="chip c-${k} ${state.topic === k ? 'on' : ''}" data-topic="${k}">${TOPICS[k][state.lang]} <small>${counts[k]}</small></button>`).join('')}
    </nav>
    <ul class="list">${shown.map((a) => itemHTML(a)).join('') || `<div class="empty">${t('empty')}</div>`}</ul>`;

  $('#edition').addEventListener('change', (e) => (location.hash = `#/d/${e.target.value}`));
  view.querySelectorAll('.chip').forEach((c) => c.addEventListener('click', () => { state.topic = c.dataset.topic; renderDigest(d.id); }));
  $('#q').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.value.trim()) location.hash = `#/search/${encodeURIComponent(e.target.value.trim())}`; });
  bindList(view);
  updateProgress();
}

// ---------- màn hình: chi tiết ----------
let dwell = null;
function flushDwell() {
  if (dwell) {
    const sec = Math.round((Date.now() - dwell.start) / 1000);
    if (sec >= 5) api.logEvent(dwell.id, 'dwell', Math.min(sec, 900));
    dwell = null;
  }
}
async function renderArticle(id) {
  const a = await api.getArticle(id);
  if (!a) { view.innerHTML = `<div class="empty">Không tìm thấy bài.</div>`; return; }
  const s = summary(a);
  const isSaved = state.saved.has(id);
  view.innerHTML = `
    <article class="detail">
      <button class="back" onclick="history.length > 1 ? history.back() : (location.hash = '#/')">← ${t('back')}</button>
      <div class="item-meta">${topicTag(a.topic)}${importanceBadge(a.importance)}${(a.follows || []).map((f) => `<span class="fol">@${esc(f)}</span>`).join('')}</div>
      <h1>${esc(title(a))}</h1>
      <div class="src">${a.cluster_size > 1 ? `<b>${a.cluster_size} ${t('sources')}</b> · ${(a.sources || [{ name: a.source, url: a.url }]).map((x) => x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>` : esc(x.name)).join(', ')}` : esc(a.source)} · ${ago(a.published_at || a.created_at)}</div>
      ${s.what ? `<section class="blk b-what"><h2>${t('what')}</h2><p>${hl(s.what)}</p></section>` : ''}
      ${s.why ? `<section class="blk b-why"><h2>${t('why')}</h2><p>${hl(s.why)}</p></section>` : ''}
      ${s.details?.length ? `<section class="blk b-det"><h2>${t('details')}</h2><ul>${s.details.map((p) => `<li>${hl(p)}</li>`).join('')}</ul></section>` : ''}
      ${a.keywords?.length ? `<div class="kw">${a.keywords.map((k) => `<button class="kwb" data-k="${esc(k)}">#${esc(k)}</button>`).join('')}</div><p class="hint">Chạm từ khóa để theo dõi.</p>` : ''}
      <div class="actions">
        <button id="save" class="btn ${isSaved ? 'on' : ''}">${isSaved ? '★ ' + t('saved') : '☆ ' + t('save')}</button>
        ${voteBtns(id)}
        <a class="btn ghost" href="${esc(a.url)}" target="_blank" rel="noopener">${t('original')} ↗</a>
      </div>
      ${state.lang === 'vi' ? `<details class="orig"><summary>Tiêu đề gốc</summary>${esc(a.title_orig)}</details>` : ''}
    </article>`;
  window.scrollTo(0, 0);

  if (!state.readSet.has(id)) { state.readSet.add(id); }
  api.logEvent(id, 'open');
  dwell = { id, start: Date.now() };

  $('#save').addEventListener('click', async (e) => {
    const on = !state.saved.has(id);
    on ? state.saved.add(id) : state.saved.delete(id);
    e.target.classList.toggle('on', on);
    e.target.textContent = on ? '★ ' + t('saved') : '☆ ' + t('save');
    await api.setSaved(id, on);
    toast(on ? 'Đã lưu bài' : 'Đã bỏ lưu');
  });
  view.querySelectorAll('.vote').forEach((b) => b.addEventListener('click', () => onVote(b)));
  view.querySelectorAll('.kwb').forEach((b) => b.addEventListener('click', async () => {
    const k = b.dataset.k;
    const follows = await api.listFollows();
    if (follows.some((f) => f.label.toLowerCase() === k)) return toast(`Đã theo dõi "${k}"`);
    await api.addFollow(k);
    toast(`Đã theo dõi "${k}"`);
  }));
}

// ---------- màn hình: danh sách chung ----------
async function renderList(heading, arts, sub = '') {
  view.innerHTML = `<header class="page-h"><h1>${heading}</h1>${sub}</header>
    <ul class="list">${arts.map((a) => itemHTML(a, { check: false })).join('') || `<div class="empty">${t('empty')}</div>`}</ul>`;
}

// ---------- màn hình: theo dõi ----------
function interestScores(events, kwMap, muted, keepNegative = false) {
  const W = { open: 1, read: 1, save: 4, unsave: -4, dismiss: -5 };
  const m = new Set(muted), sc = new Map();
  for (const e of events) {
    let w = W[e.action] ?? 0;
    if (e.action === 'dwell') w = e.value >= 60 ? 2 : e.value >= 20 ? 1 : 0;
    if (!w) continue;
    const decay = Math.pow(0.5, (Date.now() - Date.parse(e.ts)) / 86400e3 / 14);
    for (const k of kwMap.get(e.article_id) || []) if (!m.has(k)) sc.set(k, (sc.get(k) || 0) + w * decay);
  }
  if (keepNegative) return [...sc.entries()];
  return [...sc.entries()].filter(([, v]) => v > 0.5).sort((a, b) => b[1] - a[1]).slice(0, 20);
}
async function renderFollows() {
  const [follows, events, muted] = await Promise.all([api.listFollows(), api.recentEvents(), api.listMuted()]);
  const arts = [...(await api.allArticles()), ...(await api.listSaved())];
  const top = interestScores(events, new Map(arts.map((a) => [a.id, a.keywords || []])), muted);
  const max = top[0]?.[1] || 1;
  view.innerHTML = `
    <header class="page-h"><h1>Theo dõi</h1><p>Người, tổ chức, từ khóa anh muốn bám sát. App tự gom tin và gắn nhãn @.</p></header>
    <form id="addf" class="addf"><input name="label" placeholder="Thêm: Elon Musk, Yonex, lãi suất…" required /><button class="btn">Thêm</button></form>
    <ul class="follows">${follows.map((f) => `<li><a href="#/f/${encodeURIComponent(f.label)}">@${esc(f.label)}</a>${f.server ? '<span class="muted small">tự tìm tin</span>' : `<button data-id="${f.id}" aria-label="Bỏ theo dõi">×</button>`}</li>`).join('') || '<li class="muted">Chưa theo dõi ai.</li>'}</ul>
    <p class="muted small">Mục "tự tìm tin" được hệ thống tìm riêng mỗi giờ. Mục anh thêm ở đây dùng để lọc trong tin đã có; muốn hệ thống tìm thêm tin riêng cho mục đó, anh nhắn Claude.</p>
    <header class="page-h sub"><h2>Anh đang quan tâm</h2><p>Học tự động từ bài anh mở, đọc lâu và lưu trên thiết bị này. Tin khớp các từ khóa này được đẩy lên đầu bản tin.</p></header>
    <ul class="interests">${top.map(([k, v]) => `<li><span class="ik">${esc(k)}</span><span class="ibar"><i style="width:${(v / max) * 100}%"></i></span><button data-k="${esc(k)}" title="Tắt từ khóa">×</button></li>`).join('') || '<li class="muted">Đọc thêm vài bài để app học sở thích của anh.</li>'}</ul>
    ${muted.length ? `<p class="muted small">Đã tắt: ${muted.map((m) => `<button class="unmute" data-k="${esc(m)}">${esc(m)} ↺</button>`).join(' ')}</p>` : ''}`;
  $('#addf').addEventListener('submit', async (e) => {
    e.preventDefault();
    const label = e.target.label.value.trim();
    if (!label) return;
    await api.addFollow(label);
    toast(`Đã theo dõi "${label}"`);
    renderFollows();
  });
  view.querySelectorAll('.follows button').forEach((b) => b.addEventListener('click', async () => { await api.removeFollow(b.dataset.id); renderFollows(); }));
  view.querySelectorAll('.interests button').forEach((b) => b.addEventListener('click', async () => { await api.muteKeyword(b.dataset.k, true); renderFollows(); }));
  view.querySelectorAll('.unmute').forEach((b) => b.addEventListener('click', async () => { await api.muteKeyword(b.dataset.k, false); renderFollows(); }));
}

// ---------- màn hình: cài đặt ----------
async function renderSettings() {
  const theme = localStorage.getItem('theme') || 'auto';
  const topic = api.ntfyTopic();
  const m = await api.meta();
  view.innerHTML = `
    <header class="page-h"><h1>Cài đặt</h1></header>
    <div class="card">
      <h3>Nhận thông báo</h3>
      <p>Bản tin lúc <b>10:00</b>, <b>19:00</b> và tin nóng được gửi qua app miễn phí <b>ntfy</b> (không cần tài khoản).</p>
      <ol class="steps">
        <li>Cài app <b>ntfy</b> từ App Store hoặc Google Play.</li>
        <li>Mở app, bấm <b>+</b> và nhập tên topic: <code id="topic">${esc(topic)}</code> <button id="copy" class="mini">Chép</button></li>
        <li>Bấm <b>Subscribe</b>. Xong.</li>
      </ol>
    </div>
    <div class="card">
      <h3>Ngôn ngữ tóm tắt</h3>
      <div class="seg"><button data-lang="vi" class="${state.lang === 'vi' ? 'on' : ''}">Tiếng Việt</button><button data-lang="en" class="${state.lang === 'en' ? 'on' : ''}">English</button></div>
    </div>
    <div class="card">
      <h3>Giao diện</h3>
      <div class="seg">${[['auto', 'Tự động'], ['light', 'Sáng'], ['dark', 'Tối']].map(([k, v]) => `<button data-theme="${k}" class="${theme === k ? 'on' : ''}">${v}</button>`).join('')}</div>
    </div>
    <div class="card">
      <h3>Cài app lên điện thoại</h3>
      <p><b>iPhone:</b> mở bằng Safari → nút Chia sẻ → "Thêm vào MH chính".<br><b>Android:</b> Chrome → menu ⋮ → "Cài đặt ứng dụng".</p>
    </div>
    <p class="muted small">${api.DEMO ? 'Đang hiển thị dữ liệu mẫu (chưa có lượt cập nhật đầu tiên).' : `Cập nhật lần cuối: ${m.updated_at ? ago(m.updated_at) : '—'}. Bài lưu và lịch sử đọc nằm trên thiết bị này.`}</p>`;
  $('#copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(topic); toast('Đã chép tên topic'); } catch { toast('Anh chép tay giúp em: ' + topic); } });
  view.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => { setLang(b.dataset.lang); renderSettings(); }));
  view.querySelectorAll('[data-theme]').forEach((b) => b.addEventListener('click', () => { localStorage.setItem('theme', b.dataset.theme); applyTheme(); renderSettings(); }));
}

// ---------- điều hướng ----------
function setLang(l) {
  state.lang = l;
  localStorage.setItem('lang', l);
  document.documentElement.lang = l;
  $('#lang').textContent = l === 'vi' ? 'EN' : 'VI';
}
function applyTheme() {
  const th = localStorage.getItem('theme') || 'auto';
  document.documentElement.dataset.theme = th === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : th;
}
async function route() {
  flushDwell();
  const h = location.hash.slice(1) || '/';
  const [, page, arg] = h.split('/');
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === (page || 'd') || (page === 'f' && a.dataset.tab === 'follows') || (page === 'a' && a.dataset.tab === 'd')));
  try {
    if (!page || page === 'd') await renderDigest(arg);
    else if (page === 'a') await renderArticle(arg);
    else if (page === 'saved') await renderList('Bài đã lưu', await api.listSaved());
    else if (page === 'follows') await renderFollows();
    else if (page === 'f') { const l = decodeURIComponent(arg); await renderList('@' + esc(l), await api.articlesForFollow(l), '<p>Tin liên quan, mới nhất trước.</p>'); }
    else if (page === 'search') { const q = decodeURIComponent(arg); await renderList(`Kết quả: “${esc(q)}”`, await api.search(q)); }
    else if (page === 'settings') await renderSettings();
    else await renderDigest();
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="empty">Lỗi tải dữ liệu: ${esc(e.message)}</div>`;
  }
}

async function start() {
  applyTheme();
  setLang(state.lang);
  $('#lang').addEventListener('click', () => { setLang(state.lang === 'vi' ? 'en' : 'vi'); route(); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  [state.saved, votesState.map] = await Promise.all([api.savedIds(), api.getVotes(), loadReadState()]);
  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flushDwell());
  await route();
  if (api.DEMO) $('#demo-banner').hidden = false;
}
start();
