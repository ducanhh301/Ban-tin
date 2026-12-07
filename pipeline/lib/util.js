import crypto from 'node:crypto';

export const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Giờ Việt Nam (UTC+7, không có giờ mùa hè)
export function vnNow(d = new Date()) {
  const v = new Date(d.getTime() + 7 * 3600e3);
  return { hour: v.getUTCHours(), minute: v.getUTCMinutes(), date: v.toISOString().slice(0, 10) };
}
export function vnDayStartUTC(d = new Date()) {
  const { date } = vnNow(d);
  return new Date(Date.parse(date + 'T00:00:00Z') - 7 * 3600e3);
}

export function stripHtml(s = '') {
  return s
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

const UA = 'Mozilla/5.0 (compatible; PersonalNewsDigest/1.0)';
export async function fetchText(url, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA, accept: '*/*' }, signal: ctrl.signal, redirect: 'follow' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

// Lấy phần thân bài (các thẻ <p>) để AI tóm tắt sát nội dung hơn. Không lưu toàn văn.
export async function fetchArticleText(url) {
  if (/news\.google\.com/.test(url)) return '';
  try {
    const html = await fetchText(url, 12000);
    const paras = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => stripHtml(m[1]))
      .filter((p) => p.length > 60);
    return paras.join('\n').slice(0, 5000);
  } catch {
    return '';
  }
}

const STOP = new Set('the a an of to in on for and or is are with as at by from after over says said new vs its it this that be has have was were will could would not how why what who amid into about up out more than'.split(' '));
export function tokens(s = '') {
  return new Set(
    s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w))
  );
}
export function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n / (a.size + b.size - n);
}
