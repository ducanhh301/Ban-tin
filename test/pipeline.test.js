// Chạy thử toàn bộ pipeline với RSS, AI và Supabase giả lập.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Parser from 'rss-parser';
import { fakeSupabase } from './fake-supabase.js';

process.env.SUPABASE_URL = 'https://fake.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'fake';
process.env.GEMINI_API_KEY = 'fake';
process.env.AI_DELAY_MS = '0';

const tables = { follows: [{ id: 1, label: 'Pickleball', query: 'pickleball' }], push_subscriptions: [] };
const db = fakeSupabase(tables);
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
  if (url.startsWith('https://fake.supabase.co')) return db(url, init);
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
const { digest } = await import('../pipeline/digest.js');

test('collect: lọc tin cũ, gộp trùng, bỏ tin rác, tóm tắt tin quan trọng', async () => {
  const r = await collect();
  const arts = tables.articles;
  assert.equal(arts.find((a) => a.url === 'https://ex.com/old'), undefined, 'tin cũ bị loại');
  const ready = arts.filter((a) => a.status === 'ready');
  assert.equal(ready.length, 2, 'một tin lãi suất + một tin pickleball');
  const rate = ready.find((a) => a.topic === 'kinh-te');
  assert.equal(rate.cluster_size, 2, 'tin trùng được gộp');
  assert.equal(arts.find((a) => a.url === 'https://ex.com/3').status, 'skipped');
  const pb = ready.find((a) => a.topic === 'kinh-doanh');
  assert.deepEqual(pb.follows, ['Pickleball']);
  assert.equal(pb.source, 'Example Times');
  assert.match(rate.summary_vi.lead, /\*\*quan trọng\*\*/);
  assert.equal(r.ready, 2);
  assert.equal(aiPrompts.length, 2, 'chỉ 2 lượt AI: 1 phân loại + 1 tóm tắt');
});

test('collect lần 2: không xử lý lại tin đã có', async () => {
  const before = aiPrompts.length;
  const r = await collect();
  assert.equal(r.added, 0);
  assert.equal(aiPrompts.length, before);
});

test('digest: tạo bản tin, tin khẩn đứng đầu', async () => {
  const d = await digest({ wait: false });
  assert.equal(d.count, 2);
  const row = tables.digests[0];
  const first = tables.articles.find((a) => a.id === row.article_ids[0]);
  assert.equal(first.importance, 5);
});
