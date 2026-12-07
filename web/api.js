// Lớp dữ liệu: Supabase thật, hoặc dữ liệu mẫu khi chưa cấu hình.
const cfg = window.APP_CONFIG || {};
export const DEMO = !cfg.supabaseUrl;

const ARTICLE_COLS = 'id,url,source,title_orig,published_at,created_at,topic,importance,cluster_size,keywords,follows,title_vi,title_en,summary_vi,summary_en';
let sb = null;

async function client() {
  if (!sb) {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
    sb = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, detectSessionInUrl: true } });
  }
  return sb;
}
async function run(p) {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

// ---------- Chế độ xem thử ----------
let demo = null;
const LS = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('demo:' + k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem('demo:' + k, JSON.stringify(v)),
};
async function demoData() {
  if (!demo) demo = await (await fetch('./demo-data.json')).json();
  return demo;
}

// ---------- API ----------
export async function getSession() {
  if (DEMO) return { user: { email: 'xem-thu@demo' } };
  const c = await client();
  return (await c.auth.getSession()).data.session;
}
export async function signIn(email) {
  const c = await client();
  const { error } = await c.auth.signInWithOtp({ email, options: { emailRedirectTo: location.href.split('#')[0] } });
  if (error) throw error;
}
export async function signOut() { if (!DEMO) await (await client()).auth.signOut(); }

export async function listDigests(limit = 14) {
  if (DEMO) return (await demoData()).digests;
  return run((await client()).from('digests').select('id,edition,created_at,article_ids,headline').order('created_at', { ascending: false }).limit(limit));
}
export async function getArticles(ids) {
  if (!ids.length) return [];
  if (DEMO) { const d = await demoData(); return d.articles.filter((a) => ids.includes(a.id)); }
  return run((await client()).from('articles').select(ARTICLE_COLS).in('id', ids));
}
export async function getArticle(id) { return (await getArticles([id]))[0]; }

export async function search(term) {
  term = term.trim();
  if (!term) return [];
  if (DEMO) {
    const t = term.toLowerCase();
    return (await demoData()).articles.filter((a) => (a.title_vi + a.title_orig + a.keywords.join(' ')).toLowerCase().includes(t));
  }
  const like = `%${term.replace(/[%,()]/g, ' ')}%`;
  return run((await client()).from('articles').select(ARTICLE_COLS).eq('status', 'ready')
    .or(`title_vi.ilike.${like},title_orig.ilike.${like}`).order('created_at', { ascending: false }).limit(50));
}

export async function articlesForFollow(label) {
  if (DEMO) return (await demoData()).articles.filter((a) => (a.follows || []).includes(label));
  return run((await client()).from('articles').select(ARTICLE_COLS).eq('status', 'ready')
    .contains('follows', [label]).order('created_at', { ascending: false }).limit(60));
}

// Hành vi đọc
export async function logEvent(article_id, action, value = 0) {
  if (DEMO) { const ev = LS.get('events', []); ev.push({ article_id, action, value, ts: new Date().toISOString() }); LS.set('events', ev.slice(-2000)); return; }
  await (await client()).from('events').insert({ article_id, action, value });
}
export async function recentEvents(days = 60) {
  if (DEMO) return LS.get('events', []);
  const since = new Date(Date.now() - days * 86400e3).toISOString();
  return run((await client()).from('events').select('article_id,action,value,ts').gte('ts', since).order('ts').limit(5000));
}

// Lưu bài
export async function listSaved() {
  if (DEMO) { const ids = LS.get('saved', []); return getArticles(ids); }
  const rows = await run((await client()).from('saved').select('article_id,saved_at,articles(' + ARTICLE_COLS + ')').order('saved_at', { ascending: false }));
  return rows.map((r) => r.articles).filter(Boolean);
}
export async function savedIds() {
  if (DEMO) return new Set(LS.get('saved', []));
  return new Set((await run((await client()).from('saved').select('article_id'))).map((r) => r.article_id));
}
export async function setSaved(id, on) {
  if (DEMO) { const s = new Set(LS.get('saved', [])); on ? s.add(id) : s.delete(id); LS.set('saved', [...s]); }
  else if (on) await (await client()).from('saved').upsert({ article_id: id });
  else await (await client()).from('saved').delete().eq('article_id', id);
  await logEvent(id, on ? 'save' : 'unsave');
}

// Đối tượng theo dõi
export async function listFollows() {
  if (DEMO) return LS.get('follows', (await demoData()).follows);
  return run((await client()).from('follows').select('id,label,query').order('created_at'));
}
export async function addFollow(label, query) {
  if (DEMO) { const f = await listFollows(); f.push({ id: Date.now(), label, query }); LS.set('follows', f); return; }
  await run((await client()).from('follows').insert({ label, query: query || label }));
}
export async function removeFollow(id) {
  if (DEMO) { LS.set('follows', (await listFollows()).filter((f) => f.id !== id)); return; }
  await run((await client()).from('follows').delete().eq('id', id));
}

// Từ khóa bị tắt
export async function listMuted() {
  if (DEMO) return LS.get('muted', []);
  return (await run((await client()).from('muted_keywords').select('keyword'))).map((m) => m.keyword);
}
export async function muteKeyword(keyword, on = true) {
  if (DEMO) { const m = new Set(LS.get('muted', [])); on ? m.add(keyword) : m.delete(keyword); LS.set('muted', [...m]); return; }
  if (on) await (await client()).from('muted_keywords').upsert({ keyword });
  else await (await client()).from('muted_keywords').delete().eq('keyword', keyword);
}

// Thông báo đẩy
export async function savePushSubscription(sub) {
  if (DEMO) return;
  const json = sub.toJSON();
  await run((await client()).from('push_subscriptions').upsert({ endpoint: json.endpoint, sub: json }));
}
export const vapidKey = () => cfg.vapidPublicKey;
