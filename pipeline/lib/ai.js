// Gọi AI trả JSON. Ưu tiên Gemini (miễn phí), tự chuyển sang Groq nếu lỗi/hết lượt.
import { sleep } from './util.js';

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
const GROQ_MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
let calls = 0;
let geminiDown = false;

async function gemini(prompt) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      signal: AbortSignal.timeout(90000),
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.3 },
      }),
    }
  );
  if (!res.ok) throw Object.assign(new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`), { status: res.status });
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
}

async function groq(prompt) {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    signal: AbortSignal.timeout(90000),
    body: JSON.stringify({
      model: GROQ_MODEL,
      temperature: 0.3,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'Chỉ trả về JSON hợp lệ, không kèm giải thích.' },
        { role: 'user', content: prompt },
      ],
    }),
  });
  if (!res.ok) throw Object.assign(new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 300)}`), { status: res.status });
  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? '';
}

function parse(text) {
  const t = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const start = t.indexOf('{');
  try { return JSON.parse(t.slice(start, t.lastIndexOf('}') + 1)); } catch (e) {
    // mô hình đôi khi viết thêm sau JSON: lấy đúng khối {...} đầu tiên cân ngoặc
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < t.length; i++) {
      const c = t[i];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true; else if (c === '{') depth++; else if (c === '}' && --depth === 0) return JSON.parse(t.slice(start, i + 1));
    }
    throw e;
  }
}

export async function askJSON(prompt) {
  if (calls++ > 0) await sleep(Number(process.env.AI_DELAY_MS ?? 4500)); // giữ dưới giới hạn lượt/phút
  const providers = [];
  if (process.env.GEMINI_API_KEY && !geminiDown) providers.push(['gemini', gemini]);
  if (process.env.GROQ_API_KEY) providers.push(['groq', groq]);
  if (!providers.length) throw new Error('Chưa có GEMINI_API_KEY hoặc GROQ_API_KEY');

  let lastErr;
  for (const [name, fn] of providers) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const t0 = Date.now();
        const out = parse(await fn(prompt));
        console.log(`[ai] ${name} OK sau ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        return out;
      } catch (e) {
        lastErr = e;
        console.warn(`[ai] ${name} lỗi (lần ${attempt + 1}): ${e.message}`);
        if (name === 'gemini' && e.status === 429 && /day|daily|PerDay/i.test(e.message)) { geminiDown = true; break; }
        await sleep(e.status === 429 ? 20000 : e.status >= 500 ? 10000 : 3000);
      }
    }
  }
  throw lastErr;
}

export const aiCallCount = () => calls;
