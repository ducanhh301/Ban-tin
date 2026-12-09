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
  vi: { feed: 'Tin tức', all: 'Tất cả', read: 'đã đọc', items: 'tin', intro: 'Mở đầu', body: 'Diễn biến chính', conclusion: 'Kết', why: 'Ý nghĩa với tôi', lessons: 'Bài học rút ra', details: 'Chi tiết đáng nhớ', like: 'Hay', dislike: 'Không hợp', save: 'Lưu bài', saved: 'Đã lưu', original: 'Đọc bài gốc', sources: 'nguồn', back: 'Quay lại', important: 'Quan trọng', urgent: 'Khẩn', empty: 'Chưa có tin nào.', searchPh: 'Tìm tin, người, công ty…', more: 'Xem thêm', brain: 'Bộ não tri thức', savedT: 'Bài đã lưu', follows: 'Theo dõi', settings: 'Cài đặt', topics: 'Chủ đề', knowledge: 'Tri thức', reading: 'Đọc', ask: 'Hỏi AI về bài này', askPh: 'Hỏi thêm: bối cảnh, thuật ngữ, tác động…', send: 'Gửi', lessonsAll: 'Kho bài học', branch: 'Nhánh tri thức' },
  en: { feed: 'News', all: 'All', read: 'read', items: 'stories', intro: 'Background', body: 'What happened', conclusion: 'Outcome', why: 'Why it matters to me', lessons: 'Lessons', details: 'Key details', like: 'Useful', dislike: 'Not for me', save: 'Save', saved: 'Saved', original: 'Read original', sources: 'sources', back: 'Back', important: 'Important', urgent: 'Urgent', empty: 'No stories yet.', searchPh: 'Search stories, people, companies…', more: 'Show more', brain: 'Knowledge brain', savedT: 'Saved', follows: 'Following', settings: 'Settings', topics: 'Topics', knowledge: 'Knowledge', reading: 'Read', ask: 'Ask AI about this story', askPh: 'Ask: background, terms, impact…', send: 'Send', lessonsAll: 'Lesson library', branch: 'Knowledge branch' },
};
const DAYS_VI = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const DAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const state = { lang: localStorage.getItem('lang') || 'vi', readSet: new Set(), saved: new Set(), limit: 60 };
const $ = (s, el = document) => el.querySelector(s);
const view = $('#view');
const t = (k) => T[state.lang][k];

// ---------- tiện ích ----------
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hl = (s = '') => esc(s).replace(/\*\*(.+?)\*\*/g, '<mark>$1</mark>');
const plain = (s = '') => String(s).replace(/\*\*/g, '');
const enc = encodeURIComponent;
// viết hoa chữ cái đầu khi hiển thị (khái niệm, từ khóa lưu chữ thường)
const cap = (x = '') => { const v = String(x); return v ? v[0].toLocaleUpperCase('vi') + v.slice(1) : v; };
function summary(a) {
  const s = (state.lang === 'en' ? a.summary_en : a.summary_vi) || a.summary_vi || {};
  return {
    what: s.what || s.lead || '', intro: s.intro || '', body: s.body || [], conclusion: s.conclusion || '',
    why: s.why || s.implication || '', lessons: s.lessons || [], details: s.details || [...(s.points || []), ...(s.numbers || [])],
  };
}
const title = (a) => (state.lang === 'en' ? a.title_en : a.title_vi) || a.title_vi || a.title_orig;
const sourceNames = (a) => (a.sources || [{ name: a.source }]).map((x) => x.name);
// Ngày theo giờ Việt Nam
function vnDate(iso) { const d = new Date(Date.parse(iso) + 7 * 3600e3); return { key: d.toISOString().slice(0, 10), dow: d.getUTCDay(), d: d.getUTCDate(), m: d.getUTCMonth() + 1, y: d.getUTCFullYear(), hh: d.getUTCHours(), mm: d.getUTCMinutes() }; }
const pad = (n) => String(n).padStart(2, '0');
const dayLabel = (v) => `${(state.lang === 'en' ? DAYS_EN : DAYS_VI)[v.dow]}, ${pad(v.d)}/${pad(v.m)}/${v.y}`;
const dayTag = (v) => `${state.lang === 'en' ? DAYS_EN[v.dow].slice(0, 3) : DAYS_SHORT[v.dow]} · ${pad(v.d)}/${pad(v.m)}/${v.y}`;
const stamp = (a) => a.published_at || a.created_at;
const isVN = (a) => (a.vn !== undefined ? !!a.vn : /vnexpress(?! thế giới)|cafef|tuổi trẻ|thanh niên|vneconomy|đầu tư|vietnamplus/i.test(a.source || ''));
function ago(iso) {
  if (!iso) return '';
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (state.lang === 'en') return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
  return m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.round(m / 60)} giờ trước` : `${Math.round(m / 1440)} ngày trước`;
}
function importanceBadge(n) {
  if (n >= 5) return `<span class="imp imp5">${t('urgent')}</span>`;
  if (n >= 4) return `<span class="imp imp4">${t('important')}</span>`;
  return '';
}
const topicTag = (k) => `<a class="tag t-${k}" href="#/t/${k}">${esc(TOPICS[k]?.[state.lang] || k)}</a>`;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2400);
}
const icon = {
  feed: '<svg viewBox="0 0 24 24"><path d="M4 5h16M4 10h16M4 15h10M4 20h7"/></svg>',
  saved: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
  brain: '<svg viewBox="0 0 24 24"><circle cx="6" cy="7" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="17" r="2.5"/><path d="M8.3 8.2l2.6 6.6M15.8 7.4l-2.7 7.3M8.5 6.8l7-.6"/></svg>',
  lesson: '<svg viewBox="0 0 24 24"><path d="M12 3a6 6 0 0 0-3.5 10.9V17h7v-3.1A6 6 0 0 0 12 3zM9.5 20.5h5"/></svg>',
  follow: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/></svg>',
  doc: '<svg viewBox="0 0 24 24"><path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h4"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>',
};

// ---------- 👍/👎 và sở thích ----------
const votesState = { map: {} };
const voteBtns = (id) => { const v = votesState.map[id] || 0; return `<span class="votes"><button class="vote up ${v > 0 ? 'on' : ''}" data-v="1" data-id="${id}" aria-label="${t('like')}" title="${t('like')}">👍</button><button class="vote down ${v < 0 ? 'on' : ''}" data-v="-1" data-id="${id}" aria-label="${t('dislike')}" title="${t('dislike')}">👎</button></span>`; };
async function onVote(btn) {
  const id = btn.dataset.id, v = Number(btn.dataset.v);
  const next = votesState.map[id] === v ? 0 : v;
  if (next) votesState.map[id] = next; else delete votesState.map[id];
  document.querySelectorAll(`.vote[data-id="${id}"]`).forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === next));
  await api.setVote(id, next);
  if (next) toast(next > 0 ? 'Đã ghi nhận: tin kiểu này sẽ lên đầu' : 'Đã ghi nhận: tin kiểu này sẽ xuống dưới');
}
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

// ---------- trạng thái đã đọc ----------
async function loadReadState() {
  const s = new Set();
  for (const e of await api.recentEvents()) {
    if (e.action === 'open' || e.action === 'read') s.add(e.article_id);
    if (e.action === 'unread') s.delete(e.article_id);
  }
  state.readSet = s;
}
async function toggleRead(id, el) {
  const on = !state.readSet.has(id);
  on ? state.readSet.add(id) : state.readSet.delete(id);
  el.closest('.item')?.classList.toggle('done', on);
  await api.logEvent(id, on ? 'read' : 'unread');
}

// ---------- thanh bên trái ----------
async function renderSide(active) {
  const [all, follows, saved] = await Promise.all([api.allArticles(), api.listFollows(), api.listSaved()]);
  const counts = {};
  all.forEach((a) => (counts[a.topic] = (counts[a.topic] || 0) + 1));
  const todayKey = vnDate(new Date().toISOString()).key;
  const today = all.filter((a) => vnDate(stamp(a)).key === todayKey).length;
  const g = api.brainGraph(state.lang);
  const m = await api.meta();
  const open = JSON.parse(localStorage.getItem('sideOpen') || '{}');
  // nhóm thu gọn: bấm tiêu đề mới sổ xuống (tự mở khi đang xem mục bên trong)
  const group = (id, label, inner, forceOpen, n) => `<details class="side-sec grp" data-g="${id}" ${open[id] || forceOpen ? 'open' : ''}><summary><span>${label}</span><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></summary><div class="grp-body">${inner}</div></details>`;
  const link = (href, key, label, n, ic = '') => `<a href="${href}" class="nav ${active === key ? 'on' : ''}">${ic}<span>${label}</span></a>`;
  $('#side').innerHTML = `
    <a href="#/" class="side-brand"><span class="logo">AN</span><span><b>App news</b><small>${m.updated_at ? (state.lang === 'en' ? 'Updated ' : 'Cập nhật ') + ago(m.updated_at) : ''}</small></span></a>
    <div class="side-sec"><h4>${t('reading')}</h4>
      ${link('#/', 'feed', t('feed'), today ? `+${today}` : '', icon.feed)}
      ${link('#/saved', 'saved', t('savedT'), saved.length || '', icon.saved)}
    </div>
    ${group('topics', t('topics'), Object.keys(TOPICS).map((k) => link(`#/t/${k}`, 't:' + k, TOPICS[k][state.lang], counts[k] || 0, `<i class="dot t-${k}"></i>`)).join(''), active.startsWith('t:'), all.length)}
    <div class="side-sec"><h4>${t('knowledge')}</h4>
      ${link('#/brain', 'brain', t('brain'), g.items.length || '', icon.brain)}
    </div>
    ${group('follows', t('follows'), follows.map((f) => link(`#/f/${enc(f.label)}`, 'f:' + f.label, esc(cap(f.label)), '', '<i class="at">@</i>')).join('') + link('#/follows', 'follows', state.lang === 'en' ? 'Manage' : 'Quản lý theo dõi', '', icon.follow), active.startsWith('f:') || active === 'follows', follows.length)}
    <div class="side-foot">
      ${link('#/settings', 'settings', t('settings'), '', icon.settings)}
      <button class="side-lang">${state.lang === 'vi' ? 'English' : 'Tiếng Việt'}</button>
    </div>`;
  $('#side .side-lang').addEventListener('click', switchLang);
  $('#side').querySelectorAll('details.grp').forEach((d) => d.addEventListener('toggle', () => { const o = JSON.parse(localStorage.getItem('sideOpen') || '{}'); o[d.dataset.g] = d.open; localStorage.setItem('sideOpen', JSON.stringify(o)); }));
}
function closeMenu() { document.body.classList.remove('menu-open'); $('#scrim').hidden = true; }

// ---------- thẻ tin ----------
function itemHTML(a) {
  const s = summary(a);
  const v = vnDate(stamp(a));
  return `<li class="item${state.readSet.has(a.id) ? ' done' : ''}" data-id="${a.id}">
    <button class="check" aria-label="Đánh dấu đã đọc"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>
    <div class="item-main">
      <div class="item-meta">${topicTag(a.topic)}${isVN(a) ? '<span class="vn-tag">Việt Nam</span>' : ''}${importanceBadge(a.importance)}${(a.follows || []).map((f) => `<span class="fol">@${esc(cap(f))}</span>`).join('')}<span class="date-tag">${dayTag(v)} · <b>${pad(v.hh)}:${pad(v.mm)}</b></span></div>
      <a class="item-body" href="#/a/${a.id}">
        <h3>${esc(title(a))}</h3>
        ${s.what ? `<p class="lead">${esc(plain(s.what))}</p>` : ''}
      </a>
      <div class="item-foot">
        <span class="src">${a.cluster_size > 1 ? `<b>${a.cluster_size} ${t('sources')}</b> · ${esc(sourceNames(a).slice(0, 3).join(', '))}` : esc(a.source)} · ${ago(stamp(a))}${state.saved.has(a.id) ? ' · ★' : ''}${api.inBrain(a.id) ? ' · <span class="in-brain" title="Đã vào bộ não">◆</span>' : ''}</span>
        ${voteBtns(a.id)}
      </div>
    </div>
  </li>`;
}
function bindList(root) {
  root.querySelectorAll('.vote').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); onVote(b); }));
  root.querySelectorAll('.check').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); toggleRead(b.closest('.item').dataset.id, b); }));
}
// Danh sách chia theo ngày; trong ngày xếp theo mức quan trọng + sở thích
async function groupedList(arts, { sortByPref = true, headers = true } = {}) {
  const pref = sortByPref ? await preferenceScorer() : () => 0;
  const days = new Map();
  for (const a of arts) { const k = vnDate(stamp(a)).key; if (!days.has(k)) days.set(k, []); days.get(k).push(a); }
  const keys = [...days.keys()].sort().reverse();
  let shown = 0, html = '';
  for (const k of keys) {
    if (shown >= state.limit) break;
    const list = days.get(k).sort((a, b) => (b.importance + pref(b)) - (a.importance + pref(a)) || stamp(b).localeCompare(stamp(a)));
    const take = list.slice(0, state.limit - shown);
    shown += take.length;
    const v = vnDate(stamp(take[0]));
    const read = list.filter((a) => state.readSet.has(a.id)).length;
    html += `<section class="day">${headers ? '' : '<!--'}<header class="day-h"><h2>${dayLabel(v)}</h2><span>${list.length} ${t('items')} · ${read} ${t('read')}</span></header>${headers ? '' : '-->'}<ul class="list">${take.map(itemHTML).join('')}</ul></section>`;
  }
  if (arts.length > shown) html += `<button id="more" class="btn ghost more">${t('more')} (${arts.length - shown})</button>`;
  return html || `<div class="empty">${t('empty')}</div>`;
}
function bindMore(rerender) { $('#more')?.addEventListener('click', () => { state.limit += 60; rerender(); }); }

// ---------- màn hình: newsfeed (lọc theo Ngày / Tuần / Tháng / Năm như app thu chi) ----------
const PERIODS = { day: ['Ngày', 'Day'], week: ['Tuần', 'Week'], month: ['Tháng', 'Month'], year: ['Năm', 'Year'] };
const keyDate = (k) => new Date(k + 'T00:00:00Z');
const dateKey = (d) => d.toISOString().slice(0, 10);
const todayKey = () => vnDate(new Date().toISOString()).key;
function periodRange(period, anchor) {
  const d = keyDate(anchor);
  let from, to;
  if (period === 'day') { from = to = d; }
  else if (period === 'week') { const dow = (d.getUTCDay() + 6) % 7; from = new Date(d - dow * 864e5); to = new Date(+from + 6 * 864e5); }
  else if (period === 'month') { from = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); to = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)); }
  else { from = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)); to = new Date(Date.UTC(d.getUTCFullYear(), 11, 31)); }
  const fd = { d: from.getUTCDate(), m: from.getUTCMonth() + 1, y: from.getUTCFullYear(), dow: from.getUTCDay() };
  const td = { d: to.getUTCDate(), m: to.getUTCMonth() + 1, y: to.getUTCFullYear() };
  const en = state.lang === 'en';
  const label = period === 'day' ? dayLabel(fd)
    : period === 'week' ? `${pad(fd.d)}/${pad(fd.m)} – ${pad(td.d)}/${pad(td.m)}/${td.y}`
    : period === 'month' ? `${en ? 'Month' : 'Tháng'} ${fd.m}/${fd.y}` : `${en ? 'Year' : 'Năm'} ${fd.y}`;
  const isCurrent = dateKey(from) <= todayKey() && todayKey() <= dateKey(to);
  return { from: dateKey(from), to: dateKey(to), label, isCurrent };
}
function shiftAnchor(period, anchor, dir) {
  const d = keyDate(anchor);
  if (period === 'day') d.setUTCDate(d.getUTCDate() + dir);
  else if (period === 'week') d.setUTCDate(d.getUTCDate() + 7 * dir);
  else if (period === 'month') { d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + dir); }
  else d.setUTCFullYear(d.getUTCFullYear() + dir);
  const k = dateKey(d);
  return k > todayKey() ? todayKey() : k;
}
async function renderFeed(topic) {
  const every = await api.allArticles();
  if (!state.period) state.period = localStorage.getItem('period') || 'day';
  if (!state.anchor) {
    // mở app: về ngày mới nhất có tin
    const latest = every.map((a) => vnDate(stamp(a)).key).sort().pop();
    state.anchor = latest && latest < todayKey() && !every.some((a) => vnDate(stamp(a)).key === todayKey()) ? latest : todayKey();
  }
  const r = periodRange(state.period, state.anchor);
  const inRange = every.filter((a) => { const k = vnDate(stamp(a)).key; return k >= r.from && k <= r.to; });
  if (!state.region) state.region = localStorage.getItem('region') || 'all';
  const inRegion = inRange.filter((a) => state.region === 'all' || (state.region === 'vn') === isVN(a));
  const shown = inRegion.filter((a) => !topic || a.topic === topic);
  const counts = {};
  inRegion.forEach((a) => (counts[a.topic] = (counts[a.topic] || 0) + 1));
  const read = shown.filter((a) => state.readSet.has(a.id)).length;
  const hot = shown.filter((a) => a.importance >= 4).length;
  const oldest = every.map((a) => vnDate(stamp(a)).key).sort()[0] || todayKey();
  const en = state.lang === 'en';
  view.innerHTML = `
    <header class="feed-h">
      <h1>${topic ? esc(TOPICS[topic]?.[state.lang] || topic) : t('feed')}</h1>
      <div class="period">
        <div class="seg period-seg" role="tablist">${Object.entries(PERIODS).map(([k, v]) => `<button data-p="${k}" class="${state.period === k ? 'on' : ''}" role="tab">${v[en ? 1 : 0]}</button>`).join('')}</div>
        <div class="period-nav">
          <button class="pn" id="prev" aria-label="Trước" ${r.from <= oldest ? 'disabled' : ''}>‹</button>
          <div class="period-label"><b>${esc(r.label)}</b><small>${shown.length} ${t('items')} · ${hot} ${en ? 'important' : 'quan trọng'} · ${read} ${t('read')}</small></div>
          <button class="pn" id="next" aria-label="Sau" ${r.isCurrent ? 'disabled' : ''}>›</button>
          ${r.isCurrent ? '' : `<button class="today" id="today">${en ? 'Today' : 'Hôm nay'}</button>`}
        </div>
      </div>
      <nav class="chips" aria-label="${t('topics')}">
        <span class="seg region">${[['all', en ? 'All' : 'Tất cả'], ['vn', 'Việt Nam'], ['intl', en ? 'World' : 'Quốc tế']].map(([k, v]) => `<button data-r="${k}" class="${state.region === k ? 'on' : ''}">${v}</button>`).join('')}</span>
        <a class="chip ${!topic ? 'on' : ''}" href="#/">${en ? 'All topics' : 'Mọi chủ đề'} <small>${inRegion.length}</small></a>
        ${Object.keys(TOPICS).filter((k) => counts[k] || topic === k).map((k) => `<a class="chip c-${k} ${topic === k ? 'on' : ''}" href="#/t/${k}">${TOPICS[k][state.lang]} <small>${counts[k] || 0}</small></a>`).join('')}
      </nav>
    </header>
    ${shown.length ? await groupedList(shown, { headers: state.period !== 'day' }) : `<div class="empty">${en ? 'No stories in this period.' : 'Không có tin trong khoảng này.'}${r.isCurrent ? '' : `<br><button class="btn ghost" id="today2">${en ? 'Back to today' : 'Về hôm nay'}</button>`}</div>`}`;
  const rerender = () => { state.limit = 60; renderFeed(topic); };
  view.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => { state.region = b.dataset.r; localStorage.setItem('region', state.region); rerender(); }));
  view.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => { state.period = b.dataset.p; localStorage.setItem('period', state.period); rerender(); }));
  $('#prev')?.addEventListener('click', () => { state.anchor = shiftAnchor(state.period, r.from, -1); rerender(); });
  $('#next')?.addEventListener('click', () => { state.anchor = shiftAnchor(state.period, r.to, 1); rerender(); });
  [$('#today'), $('#today2')].forEach((b) => b?.addEventListener('click', () => { state.anchor = todayKey(); rerender(); }));
  bindList(view);
  bindMore(() => renderFeed(topic));
}

// ---------- màn hình: chi tiết bài ----------
let dwell = null;
function flushDwell() {
  if (dwell) {
    const sec = Math.round((Date.now() - dwell.start) / 1000);
    if (sec >= 5) api.logEvent(dwell.id, 'dwell', Math.min(sec, 900));
    dwell = null;
  }
}
function md(s = '') {
  // định dạng đơn giản cho câu trả lời AI: **đậm**, gạch đầu dòng, xuống dòng
  return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#{1,4}\s*(.+)$/gm, '<b>$1</b>').split(/\n{2,}/).map((p) => {
    const lines = p.split('\n').filter((l) => l.trim());
    if (lines.length && lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l))) return `<ul>${lines.map((l) => `<li>${l.replace(/^\s*([-*•]|\d+\.)\s+/, '')}</li>`).join('')}</ul>`;
    return `<p>${lines.join('<br>')}</p>`;
  }).join('');
}
async function renderArticle(id) {
  const a = await api.getArticle(id);
  if (!a) { view.innerHTML = `<div class="empty">Không tìm thấy bài.</div>`; return; }
  const s = summary(a);
  const isSaved = state.saved.has(id);
  const k = api.knowledgeOf(a);
  const v = vnDate(stamp(a));
  const srcs = a.sources || [{ name: a.source, url: a.url }];
  const thin = !s.intro && !s.body.length;
  view.innerHTML = `
    <div class="detail-wrap">
    <article class="detail">
      <button class="back" id="back">← ${t('back')}</button>
      <div class="item-meta">${topicTag(a.topic)}${importanceBadge(a.importance)}${(a.follows || []).map((f) => `<span class="fol">@${esc(cap(f))}</span>`).join('')}<span class="date-tag">${dayTag(v)} · ${pad(v.hh)}:${pad(v.mm)}</span></div>
      <h1>${esc(title(a))}</h1>
      <div class="src">${a.cluster_size > 1 ? `<b>${a.cluster_size} ${t('sources')}</b> · ` : ''}${srcs.map((x) => x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>` : esc(x.name)).join(', ')}</div>
      ${s.what ? `<p class="standfirst"><span class="kicker">${state.lang === 'en' ? 'Key point' : 'Ý chính'}</span>${hl(s.what)}</p>` : ''}
      ${(s.why || s.lessons.length) ? `<div class="keybox">${s.why ? `<div class="key-i"><b>${t('why')}</b><span>${hl(plain(s.why).length > 170 ? plain(s.why).slice(0, 167).replace(/\s+\S*$/, '') + '…' : s.why)}</span></div>` : ''}${s.lessons[0] ? `<div class="key-i"><b>${t('lessons')}</b><span>${hl(s.lessons[0])}</span></div>` : ''}</div>` : ''}
      ${thin ? `<p class="notice">${state.lang === 'en' ? 'This story still has the short summary. The full structured version will appear after the next hourly update.' : 'Bài này đang ở bản tóm tắt ngắn. Bản đủ cấu trúc (mở, thân, kết, bài học) đang được viết lại và sẽ có sau lượt cập nhật tới.'}</p>` : ''}
      ${s.intro ? `<section class="blk"><h2>${t('intro')}</h2><p>${hl(s.intro)}</p></section>` : ''}
      ${s.body.length ? `<section class="blk"><h2>${t('body')}</h2>${s.body.map((p) => `<p>${hl(p)}</p>`).join('')}</section>` : ''}
      ${s.conclusion ? `<section class="blk"><h2>${t('conclusion')}</h2><p>${hl(s.conclusion)}</p></section>` : ''}
      ${s.why ? `<section class="call b-why"><h2>${t('why')}</h2><p>${hl(s.why)}</p></section>` : ''}
      ${s.lessons.length ? `<section class="call b-lesson"><h2>${icon.lesson}${t('lessons')}</h2><ol>${s.lessons.map((p) => `<li>${hl(p)}</li>`).join('')}</ol><p class="mini-note">◆ ${state.lang === 'en' ? 'Saved to your knowledge brain' : 'Đã lưu vào bộ não tri thức'}</p></section>` : ''}
      ${s.details.length ? `<section class="blk b-det"><h2>${t('details')}</h2><ul>${s.details.map((p) => `<li>${hl(p)}</li>`).join('')}</ul></section>` : ''}
      <section class="kn"><h2>${t('branch')}</h2>
        <a class="kn-branch" href="#/brain/b/${enc(k.branch)}">${esc(k.branch)}</a>
        ${k.concepts.map((c) => `<a class="kn-c" href="#/brain/c/${enc(c)}">${esc(cap(c))}</a>`).join('')}
      </section>
      <div class="actions">
        <button id="save" class="btn ${isSaved ? 'on' : ''}">${isSaved ? '★ ' + t('saved') : '☆ ' + t('save')}</button>
        ${voteBtns(id)}
        <a class="btn ghost" href="${esc(a.url)}" target="_blank" rel="noopener">${t('original')} ↗</a>
      </div>
      ${a.keywords?.length ? `<div class="kw">${a.keywords.map((x) => `<button class="kwb" data-k="${esc(x)}" title="Theo dõi">#${esc(cap(x))}</button>`).join('')}</div>` : ''}
      ${state.lang === 'vi' ? `<details class="orig"><summary>Tiêu đề gốc</summary>${esc(a.title_orig)}</details>` : ''}
    </article>
    <aside class="chat" id="chat"></aside>
    </div>`;
  window.scrollTo(0, 0);

  state.readSet.add(id);
  api.logEvent(id, 'open');
  api.addToBrain(a);
  dwell = { id, start: Date.now() };

  $('#back').addEventListener('click', () => (history.length > 1 ? history.back() : (location.hash = '#/')));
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
    await api.addFollow(b.dataset.k);
    toast(`Đã theo dõi "${b.dataset.k}"`);
  }));
  renderChat(a);
}

// ---------- ô hỏi AI ----------
function articleContext(a) {
  const s = summary(a);
  return [`Tiêu đề: ${title(a)} (gốc: ${a.title_orig})`, `Nguồn: ${sourceNames(a).join(', ')} · ${a.url}`, s.what, s.intro, ...s.body, s.conclusion, s.why && 'Ý nghĩa: ' + s.why, s.lessons.length && 'Bài học: ' + s.lessons.join(' | '), s.details.length && 'Chi tiết: ' + s.details.join(' | ')].filter(Boolean).map(plain).join('\n');
}
async function renderChat(a, ctxText) {
  const box = $('#chat');
  let hist = api.chatHistory(a.id);
  let busy = false;
  const sugg = state.lang === 'en'
    ? ['Explain the background in simple terms', 'What does this mean for my own growth and opportunities?', 'Explain the hard terms', 'What should I watch next?']
    : ['Giải thích bối cảnh dễ hiểu hơn', 'Bài này mở ra kiến thức và cơ hội gì cho sự phát triển của tôi?', 'Giải thích các thuật ngữ khó', 'Tôi nên theo dõi gì tiếp theo?'];
  const system = `Bạn là trợ lý giải thích tin tức cho Đức Anh, người đi làm tại Việt Nam, tư duy chiến lược, dựa trên dữ liệu, không thích nội dung sáo rỗng. Khi nói về ý nghĩa hay bài học, luôn theo góc nhìn phát triển cá nhân (kiến thức, kinh nghiệm, trải nghiệm, cơ hội, tư duy, con đường phát triển của bản thân), không nhắc doanh nghiệp hay công ty.
Trả lời bằng ${state.lang === 'en' ? 'tiếng Anh' : 'tiếng Việt'}, ngắn gọn, có cấu trúc (gạch đầu dòng khi liệt kê), cụ thể và thực tế. Bám vào nội dung bài dưới đây; khi dùng kiến thức nền ngoài bài thì nói rõ là kiến thức nền; không bịa số liệu.
--- NỘI DUNG ---
${ctxText || articleContext(a)}`;
  const draw = () => {
    box.innerHTML = `
      <h2>${t('ask')}</h2>
      <div class="msgs" id="msgs">${hist.map((m) => `<div class="msg ${m.role}">${m.role === 'user' ? esc(m.content) : md(m.content)}</div>`).join('')}${busy ? '<div class="msg assistant typing"><span class="dots"><i></i><i></i><i></i></span></div>' : ''}</div>
      ${hist.length || busy ? '' : `<div class="sugg">${sugg.map((q) => `<button class="sg">${esc(q)}</button>`).join('')}</div>`}
      <form id="askf" class="askf"><textarea name="q" rows="2" placeholder="${t('askPh')}" aria-label="${t('ask')}"></textarea><button class="btn" ${busy ? 'disabled' : ''}>${t('send')}</button></form>
      <div class="chat-foot">${hist.length && !busy ? `<button id="clr" class="link">${state.lang === 'en' ? 'Clear chat' : 'Xóa hội thoại'}</button>` : '<span></span>'}<span id="ai-src"></span></div>`;
    const ms = $('#msgs'); ms.scrollTop = ms.scrollHeight;
    box.querySelectorAll('.sg').forEach((b) => b.addEventListener('click', () => ask(b.textContent)));
    $('#askf').addEventListener('submit', (e) => { e.preventDefault(); ask(e.target.q.value); });
    $('#askf textarea').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(e.target.value); } });
    $('#clr')?.addEventListener('click', () => { hist = []; api.saveChat(a.id, hist); draw(); });
    showSrc();
  };
  async function showSrc() { const el = $('#ai-src'); if (!el) return; const ok = await api.aiAvailable(); el.textContent = ok ? 'AI: ' + (api.geminiKey() ? 'Gemini' : 'Claude') : ''; }
  async function ask(q) {
    q = (q || '').trim();
    if (!q || busy) return;
    if (!(await api.aiAvailable())) return drawSetup(q);
    hist.push({ role: 'user', content: q });
    busy = true; draw();
    try {
      const ans = await api.askAI(system, hist, (txt) => { const el = box.querySelector('.typing'); if (el) el.innerHTML = md(txt); });
      hist.push({ role: 'assistant', content: ans });
    } catch (e) {
      hist.pop();
      toast(e.message === 'NO_AI' ? 'Chưa bật AI' : e.message || 'Lỗi gọi AI');
    }
    busy = false;
    api.saveChat(a.id, hist);
    draw();
  }
  function drawSetup(q) {
    box.innerHTML = `<h2>${t('ask')}</h2>
      <div class="setup">
        <p><b>Bật ô hỏi AI một lần (miễn phí):</b> dán khóa Gemini anh đã tạo trên Google AI Studio vào ô dưới. Khóa chỉ lưu trên thiết bị này và chỉ gửi tới Google.</p>
        <form id="keyf" class="keyf"><input name="k" type="password" autocomplete="off" placeholder="Dán khóa Gemini (AIza…)" /><button class="btn">Lưu</button></form>
        <p class="muted small">Lấy khóa: <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>, chép khóa "Ban-tin" có sẵn.</p>
        <p class="muted small">Hoặc hỏi ngay trên ChatGPT, không cần khóa: <a target="_blank" rel="noopener" href="https://chatgpt.com/?q=${enc((system + '\n\nCâu hỏi: ' + q).slice(0, 6000))}">mở ChatGPT kèm nội dung bài ↗</a></p>
        <button class="link" id="cancel">Quay lại</button>
      </div>`;
    $('#keyf').addEventListener('submit', (e) => { e.preventDefault(); const k = e.target.k.value.trim(); if (!k) return; api.setGeminiKey(k); toast('Đã bật ô hỏi AI'); draw(); ask(q); });
    $('#cancel').addEventListener('click', draw);
  }
  draw();
}

// ---------- bộ não tri thức ----------
function brainMap(g) {
  // Bản đồ: nhánh ở vòng ngoài, khái niệm nằm giữa các nhánh mà nó nối; đường mảnh nối khái niệm cùng xuất hiện trong một bài
  const W = 760, H = 480, cx = W / 2, cy = H / 2;
  const brs = [...g.branches.values()].sort((a, b) => b.items.length - a.items.length);
  if (!brs.length) return '';
  const bpos = new Map();
  brs.forEach((b, i) => { const ang = -Math.PI / 2 + (i / brs.length) * Math.PI * 2; bpos.set(b.name, { x: cx + Math.cos(ang) * (brs.length === 1 ? 0 : 290), y: cy + Math.sin(ang) * (brs.length === 1 ? 0 : 185), b }); });
  const cs = [...g.concepts.values()].sort((a, b) => b.items.length - a.items.length).slice(0, 36);
  const cpos = new Map();
  cs.forEach((c, i) => {
    let x = 0, y = 0, n = 0;
    for (const [br, w] of c.branches) { const p = bpos.get(br); x += p.x * w; y += p.y * w; n += w; }
    x /= n; y /= n;
    const pull = c.branches.size > 1 ? 0.35 : 0.62; // khái niệm nối nhiều nhánh nằm gần tâm
    const j = (i * 137.5) * Math.PI / 180;
    if (brs.length === 1) { const ang = (i / cs.length) * Math.PI * 2 + 0.4; cpos.set(c.name, { x: cx + Math.cos(ang) * 230, y: cy + Math.sin(ang) * 150, c }); return; }
    cpos.set(c.name, { x: cx + (x - cx) * pull + Math.cos(j) * (40 + i * 2), y: cy + (y - cy) * pull + Math.sin(j) * (30 + i * 1.5), c });
  });
  const pts = [...cpos.values()];
  for (let it = 0; it < 80; it++) for (let i = 0; i < pts.length; i++) for (let k = i + 1; k < pts.length; k++) {
    const p = pts[i], q = pts[k], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
    if (d < 74) { const f = (74 - d) / 2 / d; p.x -= dx * f; p.y -= dy * f * 0.6; q.x += dx * f; q.y += dy * f * 0.6; }
  }
  const fixed = [...bpos.values()];
  for (let it = 0; it < 40; it++) for (const p of pts) for (const b of fixed) {
    const dx = p.x - b.x, dy = p.y - b.y, w = 95, h = 38;
    if (Math.abs(dx) < w && Math.abs(dy) < h) { if (Math.abs(dy) / h > Math.abs(dx) / w) p.y = b.y + Math.sign(dy || 1) * h; else p.x = b.x + Math.sign(dx || 1) * w; }
  }
  pts.forEach((p) => { p.x = Math.max(56, Math.min(W - 56, p.x)); p.y = Math.max(30, Math.min(H - 20, p.y)); });
  let lines = '';
  for (const p of pts) for (const [br, w] of p.c.branches) { const b = bpos.get(br); lines += `<line x1="${b.x.toFixed(1)}" y1="${b.y.toFixed(1)}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" class="e-b" stroke-width="${Math.min(3, 0.8 + w * 0.5)}"/>`; }
  for (const [key, w] of g.pairs) { const [a1, b1] = key.split('|'); const p = cpos.get(a1), q = cpos.get(b1); if (p && q) lines += `<line x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${q.x.toFixed(1)}" y2="${q.y.toFixed(1)}" class="e-c" stroke-width="${Math.min(2.5, 0.6 + w * 0.4)}"/>`; }
  const r = (c) => 4 + Math.min(8, c.items.length * 1.6);
  const cnodes = pts.map((p) => `<a href="#/brain/c/${enc(p.c.name)}"><g class="n-c${p.c.branches.size > 1 ? ' bridge' : ''}"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r(p.c)}"/><text x="${p.x.toFixed(1)}" y="${(p.y - 6 - r(p.c)).toFixed(1)}">${esc(cap(p.c.name))}</text></g></a>`).join('');
  const bnodes = [...bpos.values()].map((p) => { const label = `${p.b.name} · ${p.b.items.length}`; const w = Math.max(110, label.length * 7.4 + 24); return `<a href="#/brain/b/${enc(p.b.name)}"><g class="n-b"><rect x="${(p.x - w / 2).toFixed(1)}" y="${(p.y - 15).toFixed(1)}" width="${w.toFixed(1)}" height="30" rx="15"/><text x="${p.x.toFixed(1)}" y="${(p.y + 4.5).toFixed(1)}">${esc(label)}</text></g></a>`; }).join('');
  return `<div class="map"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bản đồ tri thức">${lines}${cnodes}${bnodes}</svg><p class="map-key"><span class="k-b"></span>Nhánh kiến thức <span class="k-c"></span>Khái niệm <span class="k-x"></span>Điểm nối nhiều nhánh</p></div>`;
}
const brainHref = (it) => (it.kind === 'doc' ? '#/an/' + it.id : '#/a/' + it.id);
const brainTitle = (it) => esc(state.lang === 'en' ? it.title_en : it.title_vi);
function lessonHTML(l) {
  return `<li class="lesson"><p>${hl(l.text)}</p><a href="${brainHref(l.item)}">${brainTitle(l.item)}</a><span class="muted"> · ${esc(l.item.branch)}</span></li>`;
}
async function renderBrain() {
  const g = api.brainGraph(state.lang);
  const bridges = [...g.concepts.values()].filter((c) => c.branches.size > 1).sort((a, b) => b.branches.size - a.branches.size || b.items.length - a.items.length);
  if (!g.items.length) {
    view.innerHTML = `<header class="page-h"><h1>${t('brain')}</h1></header><div class="empty-brain">${icon.brain}<p><b>Bộ não đang trống.</b> Mỗi bài anh mở đọc sẽ tự được lưu vào đây: xếp vào một nhánh kiến thức, gắn các khái niệm cốt lõi và giữ lại bài học rút ra. Các bài chung khái niệm tự nối với nhau.</p><a class="btn" href="#/">Đọc tin</a></div>`;
    return;
  }
  view.innerHTML = `
    <header class="page-h"><h1>${t('brain')}</h1><p>Mỗi bài anh đọc và mỗi tài liệu anh gửi phân tích được xếp vào nhánh kiến thức, gắn khái niệm và giữ bài học. Khái niệm xuất hiện ở nhiều nhánh là <b>điểm nối</b> giữa các mảng kiến thức.</p></header>
    ${brainTabs('map')}
    ${brainMap(g)}
    ${bridges.length ? `<section class="sec"><h2>Điểm nối giữa các nhánh</h2><div class="bridges">${bridges.slice(0, 12).map((c) => `<a href="#/brain/c/${enc(c.name)}" class="bridge-c"><b>${esc(cap(c.name))}</b><small>${[...c.branches.keys()].map(esc).join(' ↔ ')}</small></a>`).join('')}</div></section>` : ''}
    <section class="sec"><h2>Các nhánh kiến thức</h2><div class="branches">
      ${[...g.branches.values()].sort((a, b) => b.items.length - a.items.length).map((b) => {
        const nl = b.items.reduce((s, it) => s + it.lessons_vi.length, 0);
        return `<a class="branch" href="#/brain/b/${enc(b.name)}"><h3>${esc(b.name)}</h3><p>${b.items.length} bài · ${nl} bài học</p><div>${[...b.concepts.entries()].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([c]) => `<span class="kn-c">${esc(cap(c))}</span>`).join('')}</div></a>`;
      }).join('')}
    </div></section>
    <section class="sec"><h2>Bài học mới nhất <a class="link" href="#/brain/lessons">Xem tất cả ${g.lessons.length}</a></h2><ul class="lessons">${g.lessons.slice(0, 6).map(lessonHTML).join('') || '<li class="muted">Bài học xuất hiện khi bài được viết bản đủ cấu trúc.</li>'}</ul></section>
    <section class="sec backup"><h2>Sao lưu bộ não</h2><p class="muted small">Bộ não lưu trên thiết bị này. Sao lưu để chuyển sang máy khác hoặc phòng khi xóa dữ liệu trình duyệt.</p>
      <div class="row"><button id="exp" class="btn ghost">Tải tệp sao lưu</button><button id="cpy" class="btn ghost">Chép dữ liệu</button><label class="btn ghost">Nhập tệp<input id="imp" type="file" accept="application/json,.json" hidden /></label></div></section>`;
  $('#exp').addEventListener('click', () => { const b = new Blob([api.exportBrain()], { type: 'application/json' }); const u = URL.createObjectURL(b); const l = document.createElement('a'); l.href = u; l.download = `app-news-bo-nao-${vnDate(new Date().toISOString()).key}.json`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); });
  $('#cpy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(api.exportBrain()); toast('Đã chép dữ liệu bộ não'); } catch { toast('Trình duyệt không cho chép'); } });
  $('#imp').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { const n = api.importBrain(await f.text()); toast(`Đã nhập ${n} bài`); route(); } catch (err) { toast(err.message); } });
}
async function renderBranch(name) {
  const g = api.brainGraph(state.lang);
  const b = g.branches.get(name);
  if (!b) { view.innerHTML = `<header class="page-h"><a class="back" href="#/brain">← ${t('brain')}</a><h1>${esc(cap(name))}</h1></header><div class="empty">Chưa có bài nào trong nhánh này.</div>`; return; }
  const lessons = g.lessons.filter((l) => l.item.branch === name);
  const linked = new Map();
  for (const [c] of b.concepts) for (const [br, w] of g.concepts.get(c).branches) if (br !== name) linked.set(br, (linked.get(br) || 0) + w);
  view.innerHTML = `
    <header class="page-h"><a class="back" href="#/brain">← ${t('brain')}</a><h1>${esc(name)}</h1><p>${b.items.length} bài · ${b.concepts.size} khái niệm · ${lessons.length} bài học</p></header>
    <section class="sec"><h2>Khái niệm</h2><div class="cloud">${[...b.concepts.entries()].sort((x, y) => y[1] - x[1]).map(([c, n]) => `<a class="kn-c" href="#/brain/c/${enc(c)}">${esc(cap(c))} <small>${n}</small></a>`).join('')}</div></section>
    ${linked.size ? `<section class="sec"><h2>Nối với nhánh khác</h2><div class="cloud">${[...linked.entries()].sort((x, y) => y[1] - x[1]).map(([br, n]) => `<a class="kn-branch" href="#/brain/b/${enc(br)}">${esc(br)} <small>${n}</small></a>`).join('')}</div></section>` : ''}
    <section class="sec"><h2>Bài học</h2><ul class="lessons">${lessons.map(lessonHTML).join('') || '<li class="muted">Chưa có bài học.</li>'}</ul></section>
    <section class="sec"><h2>Bài đã đọc</h2><ul class="reads">${b.items.map((it) => `<li><a href="${brainHref(it)}">${it.kind === 'doc' ? '<span class="doc-badge">Tài liệu</span>' : ''}${brainTitle(it)}</a><span class="muted"> · ${it.concepts.map((c) => esc(cap(c))).join(', ')}</span></li>`).join('')}</ul></section>`;
}
async function renderConcept(name) {
  const g = api.brainGraph(state.lang);
  const c = g.concepts.get(name);
  const others = (await api.allArticles()).filter((a) => !(c && c.items.some((it) => it.id === a.id)) && api.knowledgeOf(a).concepts.includes(name)).slice(0, 8);
  if (!c) {
    view.innerHTML = `<header class="page-h"><a class="back" href="#/brain">← ${t('brain')}</a><h1>${esc(cap(name))}</h1><p>Chưa có bài đã đọc nào gắn khái niệm này. Bài vào bộ não khi anh mở đọc.</p></header>${others.length ? `<ul class="list">${others.map(itemHTML).join('')}</ul>` : ''}`;
    bindList(view);
    return;
  }
  const related = new Map();
  for (const [key, w] of g.pairs) { const [x, y] = key.split('|'); if (x === name) related.set(y, w); else if (y === name) related.set(x, w); }
  const lessons = g.lessons.filter((l) => l.item.concepts.includes(name));
  view.innerHTML = `
    <header class="page-h"><a class="back" href="#/brain">← ${t('brain')}</a><h1>${esc(cap(name))}</h1><p>Xuất hiện trong ${c.items.length} bài đã đọc, thuộc ${[...c.branches.keys()].map((b) => `<a href="#/brain/b/${enc(b)}">${esc(b)}</a>`).join(', ')}.</p></header>
    ${related.size ? `<section class="sec"><h2>Khái niệm liên quan</h2><div class="cloud">${[...related.entries()].sort((x, y) => y[1] - x[1]).map(([r, n]) => `<a class="kn-c" href="#/brain/c/${enc(r)}">${esc(cap(r))} <small>${n}</small></a>`).join('')}</div></section>` : ''}
    <section class="sec"><h2>Bài học về "${esc(cap(name))}"</h2><ul class="lessons">${lessons.map(lessonHTML).join('') || '<li class="muted">Chưa có bài học.</li>'}</ul></section>
    <section class="sec"><h2>Bài đã đọc</h2><ul class="reads">${c.items.map((it) => `<li><a href="${brainHref(it)}">${it.kind === 'doc' ? '<span class="doc-badge">Tài liệu</span>' : ''}${brainTitle(it)}</a><span class="muted"> · ${esc(it.branch)}</span></li>`).join('')}</ul></section>
    ${others.length ? `<section class="sec"><h2>Tin mới cùng khái niệm, chưa đọc</h2><ul class="list">${others.map(itemHTML).join('')}</ul></section>` : ''}`;
  bindList(view);
}
function brainTabs(on) {
  const g = api.brainGraph(state.lang);
  const docs = api.listAnalyses().length;
  return `<nav class="tabs"><a href="#/brain" class="${on === 'map' ? 'on' : ''}">Bản đồ tri thức</a><a href="#/brain/lessons" class="${on === 'lessons' ? 'on' : ''}">Bài học</a><a href="#/analyze" class="${on === 'docs' ? 'on' : ''}">Phân tích tài liệu</a></nav>`;
}
async function renderLessons() {
  const g = api.brainGraph(state.lang);
  const by = new Map();
  for (const l of g.lessons) { if (!by.has(l.item.branch)) by.set(l.item.branch, []); by.get(l.item.branch).push(l); }
  view.innerHTML = `<header class="page-h"><h1>${t('brain')}</h1><p>Bài học đúc rút từ bài đã đọc và tài liệu đã phân tích, gom theo nhánh kiến thức.</p></header>${brainTabs('lessons')}
    ${[...by.entries()].sort((a, b) => b[1].length - a[1].length).map(([br, ls]) => `<section class="sec"><h2><a href="#/brain/b/${enc(br)}">${esc(br)}</a> <small class="muted">${ls.length}</small></h2><ul class="lessons">${ls.map(lessonHTML).join('')}</ul></section>`).join('') || '<div class="empty">Chưa có bài học. Mở đọc vài bài để bộ não bắt đầu ghi nhớ.</div>'}`;
}

// ---------- phân tích tài liệu ----------
const isUrl = (s) => /^https?:\/\/\S+$/i.test(s.trim());
function fileToImage(file) {
  // thu nhỏ ảnh: bản gửi AI tối đa 1600px, bản lưu thu nhỏ 360px
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const draw = (max, q) => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); };
      try {
        const big = draw(1600, 0.85), thumb = draw(360, 0.7);
        URL.revokeObjectURL(url);
        const bin = atob(big.split(',')[1]); const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        resolve({ mime: 'image/jpeg', b64: big.split(',')[1], blob: new Blob([bytes], { type: 'image/jpeg' }), thumb, name: file.name });
      } catch (e) { reject(new Error('Không xử lý được ảnh ' + file.name)); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Không đọc được ảnh ' + file.name)); };
    img.src = url;
  });
}
async function renderAnalyze() {
  const list = api.listAnalyses();
  const imgs = [];
  view.innerHTML = `
    <header class="page-h"><h1>Phân tích tài liệu</h1><p>Dán nội dung bài viết hoặc gửi ảnh chụp (bài báo, slide, báo cáo, bài đăng mạng xã hội). AI phân tích chuyên sâu, rút bài học, đưa lời khuyên áp dụng cho công việc của anh, rồi lưu vào bộ não tri thức.</p></header>
    ${brainTabs('docs')}
    <form id="anf" class="anf">
      <textarea name="q" rows="6" placeholder="Dán nội dung bài viết vào đây (để trống nếu chỉ gửi ảnh). Có thể dán ảnh trực tiếp bằng Ctrl+V."></textarea>
      <div class="drop" id="drop"><label class="btn ghost" for="files">＋ Thêm ảnh<input id="files" type="file" accept="image/*" multiple class="vh" /></label><span class="muted small">hoặc kéo thả ảnh vào đây · tối đa 6 ảnh</span><div class="thumbs" id="thumbs"></div></div>
      <div class="row"><button class="btn" id="go">Phân tích chuyên sâu</button><span id="anstatus" class="muted small"></span></div>
      <p class="anerr" id="anerr" hidden></p>
    </form>
    <section class="sec"><h2>Đã phân tích <small class="muted">${list.length}</small></h2>
      ${list.length ? `<ul class="docs">${list.map((d) => `<li><a href="#/an/${d.id}">${d.thumb ? `<img src="${d.thumb}" alt="" />` : `<span class="doc-ic">${icon.doc}</span>`}<span><b>${esc(d.title)}</b><small>${esc(d.branch || '')} · ${dayTag(vnDate(d.created_at))}${d.url ? ' · link' : ''}</small><em>${esc(plain(d.summary)).slice(0, 160)}</em></span></a></li>`).join('')}</ul>` : '<p class="muted">Chưa có tài liệu nào.</p>'}
    </section>`;
  const thumbs = $('#thumbs');
  const drawThumbs = () => { thumbs.innerHTML = imgs.map((im, i) => `<span class="th"><img src="${im.thumb}" alt="" /><button type="button" data-i="${i}" aria-label="Bỏ ảnh">×</button></span>`).join(''); thumbs.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { imgs.splice(Number(b.dataset.i), 1); drawThumbs(); })); };
  const addFiles = async (files) => { for (const f of [...files].filter((f) => f.type.startsWith('image/')).slice(0, 6 - imgs.length)) { try { imgs.push(await fileToImage(f)); } catch (e) { toast(e.message); } } drawThumbs(); };
  $('#files').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
  const drop = $('#drop');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); });
  $('#anf textarea').addEventListener('paste', (e) => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); addFiles(fs); } });
  $('#anf').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = e.target.q.value.trim();
    $('#anerr').hidden = true;
    if (!q && !imgs.length) return toast('Anh dán nội dung hoặc thêm ảnh');
    $('#anstatus').textContent = 'Đang kết nối AI…';
    if (!(await api.aiAvailable())) { $('#anstatus').textContent = ''; return keySetup(view.querySelector('#anf'), () => $('#go').click()); }
    const input = { url: '', text: q, images: imgs, thumb: imgs[0]?.thumb || '' };
    const go = $('#go'), st = $('#anstatus');
    go.disabled = true; go.textContent = 'Đang phân tích…';
    const t0 = Date.now(); const tick = setInterval(() => { st.textContent = `AI đang đọc và phân tích (${Math.round((Date.now() - t0) / 1000)} giây)…`; }, 1000);
    try {
      const an = await api.analyzeDoc(input);
      toast('Đã phân tích và lưu vào bộ não');
      location.hash = '#/an/' + an.id;
    } catch (err) {
      clearInterval(tick);
      go.disabled = false; go.textContent = 'Phân tích chuyên sâu'; st.textContent = '';
      const web = 'https://ducanhh301.github.io/Ban-tin/#/analyze';
      const msg = err.code === 'LINK_IN_CLAUDE'
        ? `Khung xem trong Claude không được phép mở trang web bên ngoài nên không đọc được link. Anh chọn một trong hai cách: <b>dán nội dung bài</b> (hoặc ảnh chụp bài) vào ô trên, hoặc mở <a href="${web}" target="_blank" rel="noopener">App news bản web</a> để phân tích thẳng từ link.`
        : err.message === 'NO_AI' ? 'Chưa bật AI: dán khóa Gemini ở Cài đặt.' : esc(err.message);
      $('#anerr').innerHTML = msg; $('#anerr').hidden = false;
    } finally { clearInterval(tick); }
  });
}
function keySetup(afterEl, done) {
  const box = document.createElement('div');
  box.className = 'card setup';
  box.innerHTML = `<p><b>Bật AI một lần (miễn phí):</b> dán khóa Gemini "Ban-tin" trên Google AI Studio. Khóa chỉ lưu trên thiết bị này và chỉ gửi tới Google.</p>
    <form class="keyf"><input name="k" type="password" autocomplete="off" placeholder="Dán khóa Gemini (AIza…)" /><button class="btn">Lưu và chạy</button></form>
    <p class="muted small">Lấy khóa: <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a></p>`;
  afterEl.after(box);
  box.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const k = e.target.k.value.trim(); if (!k) return; api.setGeminiKey(k); box.remove(); done(); });
}
async function renderAnalysis(id) {
  const d = api.getAnalysis(id);
  if (!d) { view.innerHTML = '<div class="empty">Không tìm thấy tài liệu.</div>'; return; }
  const cr = d.critique || {};
  view.innerHTML = `
    <div class="detail-wrap">
    <article class="detail">
      <a class="back" href="#/analyze">← Tài liệu phân tích</a>
      <div class="item-meta"><span class="doc-badge">Tài liệu của tôi</span><span class="date-tag">${dayTag(vnDate(d.created_at))}</span></div>
      <h1>${esc(d.title)}</h1>
      <div class="src">${d.source ? esc(d.source) + ' · ' : ''}${d.url ? `<a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.url.replace(/^https?:\/\//, '').slice(0, 60))}</a>` : d.input_kind === 'image' ? 'Từ ảnh anh gửi' : 'Từ nội dung anh dán'}</div>
      ${d.thumb ? `<img class="doc-thumb" src="${d.thumb}" alt="Ảnh tài liệu" />` : ''}
      ${d.summary ? `<p class="standfirst">${hl(d.summary)}</p>` : ''}
      ${d.context ? `<section class="blk"><h2>Bối cảnh</h2><p>${hl(d.context)}</p></section>` : ''}
      ${d.arguments.length ? `<section class="blk"><h2>Phân tích các luận điểm chính</h2>${d.arguments.map((x, i) => `<div class="arg"><h3><span>${i + 1}</span>${hl(x.point)}</h3><p>${hl(x.explain || '')}</p></div>`).join('')}</section>` : ''}
      ${d.knowledge.length ? `<section class="blk"><h2>Kiến thức nền</h2><dl class="terms">${d.knowledge.map((x) => `<dt>${hl(x.term)}</dt><dd>${hl(x.explain || '')}</dd>`).join('')}</dl></section>` : ''}
      ${d.data.length ? `<section class="blk b-det"><h2>Số liệu đáng nhớ</h2><ul>${d.data.map((x) => `<li>${hl(x)}</li>`).join('')}</ul></section>` : ''}
      ${(cr.strengths?.length || cr.weaknesses?.length) ? `<section class="blk"><h2>Phản biện</h2><div class="crit"><div><h3>Điểm mạnh</h3><ul>${(cr.strengths || []).map((x) => `<li>${hl(x)}</li>`).join('')}</ul></div><div><h3>Điểm yếu, giả định cần kiểm chứng</h3><ul>${(cr.weaknesses || []).map((x) => `<li>${hl(x)}</li>`).join('')}</ul></div></div>${cr.reliability ? `<p class="muted">Độ tin cậy: ${hl(cr.reliability)}</p>` : ''}</section>` : ''}
      ${d.lessons.length ? `<section class="call b-lesson"><h2>${icon.lesson}Bài học rút ra</h2><ol>${d.lessons.map((p) => `<li>${hl(p)}</li>`).join('')}</ol><p class="mini-note">◆ Đã lưu vào bộ não tri thức</p></section>` : ''}
      ${d.actions.length ? `<section class="call b-why"><h2>Gợi ý cho bản thân</h2><ol class="acts">${d.actions.map((x) => `<li><b>${hl(x.action)}</b>${x.how ? `<p>${hl(x.how)}</p>` : ''}${x.metric ? `<small>Đo bằng: ${hl(x.metric)}</small>` : ''}</li>`).join('')}</ol></section>` : ''}
      ${d.questions.length ? `<section class="blk"><h2>Câu hỏi để suy ngẫm</h2><ul>${d.questions.map((x) => `<li>${hl(x)}</li>`).join('')}</ul></section>` : ''}
      <section class="kn"><h2>${t('branch')}</h2>${d.branch ? `<a class="kn-branch" href="#/brain/b/${enc(d.branch)}">${esc(d.branch)}</a>` : ''}${(d.concepts || []).map((c) => `<a class="kn-c" href="#/brain/c/${enc(String(c).toLowerCase())}">${esc(cap(c))}</a>`).join('')}</section>
      <div class="actions"><a class="btn ghost" href="#/brain">Xem trong bộ não</a><button class="btn ghost" id="del">Xóa tài liệu</button></div>
    </article>
    <aside class="chat" id="chat"></aside>
    </div>`;
  window.scrollTo(0, 0);
  $('#del').addEventListener('click', (e) => {
    if (e.target.dataset.sure) { api.deleteAnalysis(id); toast('Đã xóa'); location.hash = '#/analyze'; return; }
    e.target.dataset.sure = '1'; e.target.textContent = 'Bấm lần nữa để xóa'; setTimeout(() => { e.target.textContent = 'Xóa tài liệu'; delete e.target.dataset.sure; }, 3000);
  });
  const ctx = [`Tài liệu: ${d.title}`, d.url && 'Link: ' + d.url, d.summary, d.context, ...d.arguments.map((x) => `${x.point}: ${x.explain}`), ...d.knowledge.map((x) => `${x.term}: ${x.explain}`), d.data.join(' | '), 'Bài học: ' + d.lessons.join(' | '), 'Lời khuyên: ' + d.actions.map((x) => x.action).join(' | '), d.excerpt && 'Trích nội dung gốc: ' + d.excerpt].filter(Boolean).map(plain).join('\n');
  renderChat({ id: d.id, title_orig: d.title, title_vi: d.title, url: d.url, source: d.source || 'Tài liệu' }, ctx);
}

// ---------- danh sách chung ----------
async function renderList(heading, arts, sub = '') {
  view.innerHTML = `<header class="page-h"><h1>${heading}</h1>${sub}</header>${await groupedList(arts, { sortByPref: false })}`;
  bindList(view);
  bindMore(() => renderList(heading, arts, sub));
}

// ---------- theo dõi ----------
async function renderFollows() {
  const [follows, events, muted] = await Promise.all([api.listFollows(), api.recentEvents(), api.listMuted()]);
  const arts = [...(await api.allArticles()), ...(await api.listSaved())];
  const top = interestScores(events, new Map(arts.map((a) => [a.id, a.keywords || []])), muted);
  const max = top[0]?.[1] || 1;
  view.innerHTML = `
    <header class="page-h"><h1>Theo dõi</h1><p>Người, tổ chức, từ khóa anh muốn bám sát. App tự gom tin và gắn nhãn @.</p></header>
    <form id="addf" class="addf"><input name="label" placeholder="Thêm: Elon Musk, Yonex, lãi suất…" required /><button class="btn">Thêm</button></form>
    <ul class="follows">${follows.map((f) => `<li><a href="#/f/${enc(f.label)}">@${esc(cap(f.label))}</a>${f.server ? '<span class="muted small">tự tìm tin</span>' : `<button data-id="${f.id}" aria-label="Bỏ theo dõi">×</button>`}</li>`).join('') || '<li class="muted">Chưa theo dõi ai.</li>'}</ul>
    <p class="muted small">Mục "tự tìm tin" được hệ thống tìm riêng mỗi giờ. Mục anh thêm ở đây dùng để lọc trong tin đã có.</p>
    <header class="page-h sub"><h2>Anh đang quan tâm</h2><p>Học từ bài anh mở, đọc lâu, lưu và 👍/👎. Tin khớp các từ khóa này được đẩy lên đầu.</p></header>
    <ul class="interests">${top.map(([k, v]) => `<li><span class="ik">${esc(cap(k))}</span><span class="ibar"><i style="width:${(v / max) * 100}%"></i></span><button data-k="${esc(k)}" title="Tắt từ khóa">×</button></li>`).join('') || '<li class="muted">Đọc thêm vài bài để app học sở thích của anh.</li>'}</ul>
    ${muted.length ? `<p class="muted small">Đã tắt: ${muted.map((m) => `<button class="unmute" data-k="${esc(m)}">${esc(cap(m))} ↺</button>`).join(' ')}</p>` : ''}`;
  $('#addf').addEventListener('submit', async (e) => {
    e.preventDefault();
    const label = e.target.label.value.trim();
    if (!label) return;
    await api.addFollow(label);
    toast(`Đã theo dõi "${label}"`);
    route();
  });
  view.querySelectorAll('.follows button').forEach((b) => b.addEventListener('click', async () => { await api.removeFollow(b.dataset.id); route(); }));
  view.querySelectorAll('.interests button').forEach((b) => b.addEventListener('click', async () => { await api.muteKeyword(b.dataset.k, true); renderFollows(); }));
  view.querySelectorAll('.unmute').forEach((b) => b.addEventListener('click', async () => { await api.muteKeyword(b.dataset.k, false); renderFollows(); }));
}

// ---------- cài đặt ----------
async function renderSettings() {
  const theme = localStorage.getItem('theme') || 'auto';
  const m = await api.meta();
  const key = api.geminiKey();
  const sync = api.syncEnabled();
  const viaClaude = !api.syncToken() && api.inClaude();
  const si = api.syncInfo();
  view.innerHTML = `
    <header class="page-h"><h1>Cài đặt</h1></header>
    <div class="card">
      <h3>Ô hỏi AI trong bài viết</h3>
      <p>${key ? 'Đang bật bằng khóa Gemini của anh (lưu trên thiết bị này).' : 'Dán khóa Gemini miễn phí (khóa "Ban-tin" trên Google AI Studio) để hỏi AI ngay trong từng bài. Khóa chỉ lưu trên thiết bị này.'}</p>
      <form id="keyf" class="keyf"><input name="k" type="password" autocomplete="off" placeholder="${key ? '•••••••• đã lưu' : 'Dán khóa Gemini (AIza…)'}" /><button class="btn">Lưu</button>${key ? '<button type="button" id="delk" class="btn ghost">Xóa khóa</button>' : ''}</form>
    </div>
    <div class="card">
      <h3>Đồng bộ điện thoại ↔ PC</h3>
      ${sync ? `<p>Đang bật. Bộ não, bài đã đọc, 👍/👎, bài lưu, phân tích tài liệu${viaClaude ? '' : ' và khóa Gemini'} tự đồng bộ giữa các máy${viaClaude ? ' qua tài khoản Claude của anh, không cần cài gì' : ''}${si.at ? `, lần cuối ${ago(si.at)}` : ''}.</p>
      ${si.err && (!si.at || si.errAt > si.at) ? `<p class="small" style="color:#c0392b">Lần đồng bộ gần nhất bị lỗi: ${esc(si.err)}</p>` : ''}
      <div class="keyf"><button id="syncnow" class="btn">Đồng bộ ngay</button>${viaClaude ? '' : '<button id="syncoff" class="btn ghost">Tắt trên máy này</button>'}</div>`
      : `<p>Làm 1 lần, dùng cùng một mã cho cả điện thoại và PC:</p>
      <p><b>1.</b> <a href="${api.TOKEN_URL}" target="_blank" rel="noopener">Mở trang tạo mã GitHub</a>, kéo xuống bấm <b>Generate token</b>, chép mã (github_pat_…).<br><b>2.</b> Dán mã vào ô dưới và bấm Lưu. Làm tương tự trên máy kia (dùng lại mã này hoặc tạo mã mới đều được).</p>
      <p class="muted small">iPhone: nếu anh mở app từ biểu tượng ở màn hình chính thì dán mã ngay trong app đó, vì Safari và app ngoài màn hình chính lưu dữ liệu riêng.</p>
      <form id="syncf" class="keyf"><input name="k" type="password" autocomplete="off" placeholder="Dán mã GitHub (github_pat_…)" /><button class="btn">Lưu</button></form>
      <p class="muted small">Dữ liệu nằm trong một Gist bí mật trên tài khoản GitHub của anh và được mã hóa, chỉ tài khoản GitHub của anh mở được.</p>`}
    </div>
    <div class="card">
      <h3>Ngôn ngữ tóm lược</h3>
      <div class="seg"><button data-lang="vi" class="${state.lang === 'vi' ? 'on' : ''}">Tiếng Việt</button><button data-lang="en" class="${state.lang === 'en' ? 'on' : ''}">English</button></div>
    </div>
    <div class="card">
      <h3>Giao diện</h3>
      <div class="seg">${[['auto', 'Tự động'], ['light', 'Sáng'], ['dark', 'Tối']].map(([k, v]) => `<button data-theme="${k}" class="${theme === k ? 'on' : ''}">${v}</button>`).join('')}</div>
    </div>
    <div class="card">
      <h3>Cài app lên điện thoại</h3>
      <p><b>iPhone:</b> mở bằng Safari, nút Chia sẻ, chọn "Thêm vào MH chính".<br><b>Android:</b> Chrome, menu ⋮, chọn "Cài đặt ứng dụng".</p>
    </div>
    <p class="muted small">${api.DEMO ? 'Đang hiển thị dữ liệu mẫu.' : `Tin cập nhật mỗi giờ, lần cuối ${m.updated_at ? ago(m.updated_at) : '—'}. ${sync ? (viaClaude ? 'Dữ liệu cá nhân được đồng bộ qua tài khoản Claude.' : 'Dữ liệu cá nhân được đồng bộ qua Gist bí mật.') : 'Bài lưu, bộ não và lịch sử đọc đang chỉ nằm trên thiết bị này.'}`}</p>`;
  $('#keyf').addEventListener('submit', (e) => { e.preventDefault(); const k = e.target.k.value.trim(); if (!k) return; api.setGeminiKey(k); toast('Đã lưu khóa, ô hỏi AI đã bật'); renderSettings(); });
  $('#syncf')?.addEventListener('submit', async (e) => {
    e.preventDefault(); const k = e.target.k.value.trim(); if (!k) return;
    toast('Đang đồng bộ…');
    try { await api.setSyncToken(k); await reloadLocal(); toast('Đã bật đồng bộ'); }
    catch (err) { api.setSyncToken(''); toast(err.message || 'Không đồng bộ được'); }
    renderSettings();
  });
  $('#syncnow')?.addEventListener('click', async () => {
    try { await api.syncNow(); await reloadLocal(); toast('Đã đồng bộ'); } catch (err) { toast(err.message || 'Không đồng bộ được'); }
    renderSettings();
  });
  $('#syncoff')?.addEventListener('click', () => { api.setSyncToken(''); toast('Đã tắt đồng bộ trên máy này'); renderSettings(); });
  $('#delk')?.addEventListener('click', () => { api.setGeminiKey(''); toast('Đã xóa khóa'); renderSettings(); });
  view.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => { setLang(b.dataset.lang); route(); }));
  view.querySelectorAll('[data-theme]').forEach((b) => b.addEventListener('click', () => { localStorage.setItem('theme', b.dataset.theme); applyTheme(); renderSettings(); }));
}

// ---------- điều hướng ----------
function setLang(l) {
  state.lang = l;
  localStorage.setItem('lang', l);
  document.documentElement.lang = l;
  document.querySelectorAll('.topbar .lang').forEach((b) => (b.textContent = l === 'vi' ? 'EN' : 'VI'));
}
function switchLang() { setLang(state.lang === 'vi' ? 'en' : 'vi'); route(); }
function applyTheme() {
  const th = localStorage.getItem('theme') || 'auto';
  document.documentElement.dataset.theme = th === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : th;
}
let lastPage = '';
async function route() {
  flushDwell();
  closeMenu();
  const h = location.hash.slice(1) || '/';
  const [, page, arg, arg2] = h.split('/');
  const key = !page ? 'feed' : page === 't' ? 't:' + arg : page === 'f' ? 'f:' + decodeURIComponent(arg || '') : page === 'a' ? '' : page === 'an' || page === 'analyze' ? 'brain' : page;
  if (page !== lastPage && page !== 'a') state.limit = 60;
  lastPage = page;
  const tab = !page || page === 't' || page === 'a' || page === 'search' ? 'feed' : ['lessons', 'analyze', 'an'].includes(page) ? 'brain' : page;
  document.querySelectorAll('.tabbar a').forEach((x) => x.classList.toggle('on', x.dataset.tab === tab));
  try {
    if (!page) await renderFeed();
    else if (page === 't') await renderFeed(arg);
    else if (page === 'a') await renderArticle(arg);
    else if (page === 'saved') await renderList(t('savedT'), await api.listSaved());
    else if (page === 'follows') await renderFollows();
    else if (page === 'f') { const l = decodeURIComponent(arg); await renderList('@' + esc(cap(l)), await api.articlesForFollow(l), '<p>Tin liên quan, mới nhất trước.</p>'); }
    else if (page === 'search') { const q = decodeURIComponent(arg); await renderList(`Kết quả: “${esc(q)}”`, await api.search(q)); }
    else if (page === 'brain' && arg === 'lessons') await renderLessons();
    else if (page === 'brain' && arg === 'b') await renderBranch(decodeURIComponent(arg2 || ''));
    else if (page === 'brain' && arg === 'c') await renderConcept(decodeURIComponent(arg2 || ''));
    else if (page === 'brain') await renderBrain();
    else if (page === 'lessons' || (page === 'brain' && arg === 'lessons')) await renderLessons();
    else if (page === 'analyze') await renderAnalyze();
    else if (page === 'an') await renderAnalysis(arg);
    else if (page === 'settings') await renderSettings();
    else await renderFeed();
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="empty">Lỗi tải dữ liệu: ${esc(e.message)}</div>`;
  }
  renderSide(key).catch(console.error);
}

async function reloadLocal() {
  [state.saved, votesState.map] = await Promise.all([api.savedIds(), api.getVotes(), loadReadState()]);
}
async function start() {
  applyTheme();
  setLang(state.lang);
  document.querySelector('.topbar .lang').addEventListener('click', switchLang);
  $('#menu').addEventListener('click', () => { document.body.classList.add('menu-open'); $('#scrim').hidden = false; });
  $('#scrim').addEventListener('click', closeMenu);
  if ('serviceWorker' in navigator && location.hostname.endsWith('github.io')) navigator.serviceWorker.register('./sw.js').catch(() => {});
  // có mã đồng bộ: lấy dữ liệu mới nhất từ máy kia trước (tối đa 5 giây, mất mạng thì dùng dữ liệu trên máy)
  if (api.syncEnabled()) {
    const first = api.syncNow().catch((e) => { toast('Chưa đồng bộ được: ' + e.message); return false; });
    const late = await Promise.race([first.then(() => false), new Promise((r) => setTimeout(() => r(true), 5000))]);
    // mạng/kho dữ liệu chậm: khi xong thì vẽ lại bằng dữ liệu mới
    if (late) first.then(async (ch) => { if (ch && !location.hash.startsWith('#/a/')) { await reloadLocal(); route(); } });
  }
  await reloadLocal();
  // bài đã vào bộ não trước khi được viết lại bản đủ cấu trúc: cập nhật bài học
  const all = await api.allArticles();
  for (const it of Object.values(api.getBrain())) if ((it.v || 1) < 3) { const a = all.find((x) => x.id === it.id); if (a && a.v >= 3) api.addToBrain(a); }
  window.addEventListener('hashchange', route);
  window.addEventListener('pagehide', () => api.flushSync());
  // đang mở app thì cứ 2 phút lấy dữ liệu mới từ máy kia
  setInterval(() => { if (document.visibilityState === 'visible' && api.syncEnabled()) api.syncNow().then(async (ch) => { if (ch && !location.hash.startsWith('#/a/')) { await reloadLocal(); route(); } }).catch(() => {}); }, 120000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { flushDwell(); api.flushSync(); return; }
    if (api.syncEnabled()) api.syncNow().then(async (ch) => { if (ch && !location.hash.startsWith('#/a/')) { await reloadLocal(); route(); } }).catch(() => {});
  });
  await route();
  if (api.DEMO) $('#demo-banner').hidden = false;
}
start();
