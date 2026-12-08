// Chạy thử toàn bộ pipeline với RSS, AI và Supabase giả lập.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Parser from 'rss-parser';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bantin-'));
process.env.DATA_DIR = DIR;
const read = (n) => JSON.parse(fs.readFileSync(path.join(DIR, n + '.json'), 'utf8'));
const notes = [];
process.env.GEMINI_API_KEY = 'fake';
process.env.AI_DELAY_MS = '0';

const aiPrompts = [];
const iso = new Date().toISOString();

Parser.prototype.parseURL = async function (url) {
  if (url.includes('bbci.co.uk/news/world')) {
    return this.parseString(`<rss version="2.0"><channel><title>BBC</title>
      <item><title>Central bank cuts rates in surprise move</title><link>https://ex.com/1</link><pubDate>${new Date().toUTCString()}</pubDate><description>The bank cut rates by half a point.</description></item>
      <item><title>Central bank cuts rates in a surprise move, markets rally</title><link>https://ex.com/2</link><pubDate>${new Date().toUTCString()}</pubDate></item>
      <item><title>Celebrity spotted at beach</title><link>https://ex.com/3</link><pubDate>${new Date().toUTCString()}</pubDate></item>
      <item><title>Old story</title><link>https://ex.com/old</link><pubDate>Mon, 01 Jan 2024 00:00:00 GMT</pubDate></item>
    </channel></rss>`);
  }
  if (url.includes('pickleball')) {
    return this.parseString(`<rss version="2.0"><channel><title>GN</title>
      <item><title>Big brand launches pickleball line - Example Times</title><link>https://news.google.com/rss/articles/xyz</link><pubDate>${new Date().toUTCString()}</pubDate></item>
    </channel></rss>`);
  }
  throw new Error('feed không có trong bài test');
};

globalThis.fetch = async (url, init) => {
  url = String(url);
  if (url.startsWith('https://ntfy.sh')) { notes.push(JSON.parse(init.body)); return new Response('{}', { status: 200 }); }
  if (url.includes('generativelanguage')) {
    const prompt = JSON.parse(init.body).contents[0].parts[0].text;
    aiPrompts.push(prompt);
    const idx = [...prompt.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
    let out;
    if (prompt.includes('Phân loại')) {
      out = { items: idx.map((i) => {
        const line = prompt.split('\n').find((l) => l.startsWith(`[${i}]`)) || '';
        if (/Celebrity/.test(line)) return { i, topic: 'doi-song', importance: 1, cluster: 'celebrity beach', keywords: ['celebrity'] };
        if (/pickleball/.test(line)) return { i, topic: 'kinh-doanh', importance: 4, cluster: 'brand pickleball launch', keywords: ['pickleball'] };
        return { i, topic: 'kinh-te', importance: 5, cluster: 'central bank surprise cut', keywords: ['central bank', 'interest rates'] };
      }) };
    } else {
      out = { items: [...new Set(idx)].map((i) => ({ i, title_vi: 'Tiêu đề ' + i, title_en: 'Title ' + i,
        vi: { lead: 'Câu dẫn **quan trọng**', points: ['Ý **một**', 'Ý hai'], numbers: [], implication: 'Ý nghĩa' },
        en: { lead: 'Lead', points: ['One'], numbers: [], implication: 'Impl' } })) };
    }
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] }), { status: 200 });
  }
  if (url.startsWith('https://ex.com/')) return new Response('<html><p>' + 'Nội dung bài viết rất dài. '.repeat(10) + '</p></html>', { status: 200 });
  throw new Error('fetch không mong đợi: ' + url);
};

const { collect } = await import('../pipeline/collect.js');
const { digest, announce } = await import('../pipeline/digest.js');

test('collect: lọc tin cũ, gộp trùng, bỏ tin rác, tóm tắt tin quan trọng', async () => {
  const r = await collect();
  const arts = read('articles');
  const seen = read('seen');
  assert.equal(seen[Object.keys(seen).find((k) => !arts.find((a) => a.id === k))] > 0, true, 'tin rác/trùng được ghi nhận đã xem');
  assert.equal(arts.length, 2, 'một tin lãi suất + một tin pickleball');
  const rate = arts.find((a) => a.topic === 'kinh-te');
  assert.equal(rate.cluster_size, 2, 'tin trùng được gộp');
  assert.equal(rate.sources.length, 1, 'cùng một báo chỉ ghi một nguồn');
  assert.match(aiPrompts[1], /NGUỒN KHÁC:\n- \(BBC World\)/, 'AI nhận nội dung nguồn khác để tóm tắt chung');
  assert.equal(rate.others, undefined);
  assert.ok(!arts.find((a) => /Celebrity|Old story/.test(a.title_orig)));
  const pb = arts.find((a) => a.topic === 'kinh-doanh');
  assert.deepEqual(pb.follows, ['Pickleball']);
  assert.equal(pb.source, 'Example Times');
  assert.match(rate.summary_vi.lead, /\*\*quan trọng\*\*/);
  assert.equal(r.ready, 2);
  assert.equal(aiPrompts.length, 2, 'chỉ 2 lượt AI: 1 phân loại + 1 tóm tắt');
});

test('collect lần 2: không xử lý lại tin đã có', async () => {
  const before = aiPrompts.length;
  const r = await collect();
  assert.equal(r.ready, 0);
  assert.equal(aiPrompts.length, before);
  assert.equal(read('articles').length, 2);
});

test('digest + announce: tin khẩn đứng đầu, thông báo qua ntfy có link', async () => {
  const d = await digest();
  assert.equal(d.picked.length, 2);
  const row = read('digests')[0];
  assert.equal(read('articles').find((a) => a.id === row.article_ids[0]).importance, 5);
  const n = notes.length;
  await announce({ wait: false });
  const last = notes.at(-1);
  assert.equal(notes.length, n + 1);
  assert.match(last.title, /Bản tin (sáng|tối): 2 tin/);
  assert.match(last.click, /#\/d\//);
  assert.equal(last.topic, 'bantin-9099efacd51d');
});
