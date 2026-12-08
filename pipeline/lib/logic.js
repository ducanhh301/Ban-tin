// Logic thuần (không I/O) để dễ kiểm thử.
import { TOPICS } from '../sources.js';
import { tokens, jaccard } from './util.js';

export const WEIGHTS = { open: 1, read: 1, save: 4, unsave: -4, dismiss: -5 };
export const HALF_LIFE_DAYS = 14;

// Điểm quan tâm cho từng từ khóa, từ lịch sử hành vi đọc.
export function interestScores(events, articleKeywords, muted = [], now = Date.now()) {
  const scores = new Map();
  const mutedSet = new Set(muted.map((m) => m.toLowerCase()));
  for (const e of events) {
    let w = WEIGHTS[e.action] ?? 0;
    if (e.action === 'dwell') w = e.value >= 60 ? 2 : e.value >= 20 ? 1 : 0;
    if (!w) continue;
    const ageDays = (now - Date.parse(e.ts)) / 86400e3;
    const decay = Math.pow(0.5, ageDays / HALF_LIFE_DAYS);
    for (const k of articleKeywords.get(e.article_id) || []) {
      const key = k.toLowerCase();
      if (mutedSet.has(key)) continue;
      scores.set(key, (scores.get(key) || 0) + w * decay);
    }
  }
  return scores;
}

export function topInterests(scores, n = 20) {
  return [...scores.entries()].filter(([, v]) => v > 0.5).sort((a, b) => b[1] - a[1]).slice(0, n);
}

export function interestMatch(article, top) {
  const set = new Map(top);
  return (article.keywords || []).reduce((s, k) => s + (set.get(k.toLowerCase()) || 0), 0);
}

export function matchFollows(text, follows) {
  const t = ` ${text.toLowerCase()} `;
  return follows
    .filter((f) => [f.label, f.query].filter(Boolean).some((s) => t.includes(s.toLowerCase().replace(/"/g, ''))))
    .map((f) => f.label);
}

// Quy tắc cảnh báo tức thời
export function shouldAlert(a, top, { vnHour, alertsToday, maxPerDay = 3 }) {
  if (a.notified || vnHour < 7 || vnHour >= 22 || alertsToday >= maxPerDay) return false;
  if (a.importance >= 5) return true;
  if (a.importance >= 4 && (interestMatch(a, top) >= 2 || (a.follows || []).length)) return true;
  return false;
}

// Tìm tin trùng sự kiện trong các tin gần đây
export function findDuplicate(item, recent) {
  const label = (item.cluster || '').toLowerCase().trim();
  const tk = tokens(item.title_orig);
  return recent.find(
    (r) => (label && r.cluster && r.cluster.toLowerCase().trim() === label) || jaccard(tk, tokens(r.title_orig)) >= 0.5
  );
}

// Chọn tin cho bản tin
export function selectDigest(candidates, top, { max = 25, perTopic = 8 } = {}) {
  const ranked = candidates
    .filter((a) => a.importance >= 3 || (a.follows || []).length)
    .map((a) => ({ a, score: a.importance * 10 + Math.min(interestMatch(a, top), 10) + ((a.follows || []).length ? 5 : 0) + Math.min(a.cluster_size || 1, 5) }))
    .sort((x, y) => y.score - x.score);
  const count = {};
  const out = [];
  for (const { a } of ranked) {
    if (out.length >= max) break;
    count[a.topic] = (count[a.topic] || 0) + 1;
    if (count[a.topic] > perTopic) continue;
    out.push(a);
  }
  return out;
}

const READER = 'một Marketing Manager tại Việt Nam làm trong ngành đồ thể thao (bóng chuyền, cầu lông, pickleball), quan tâm kinh tế, chính trị, kinh doanh, thể thao, xu hướng mới';

export function classifyPrompt(items, recentClusters) {
  return `Bạn là biên tập viên tin tức phục vụ ${READER}.
Phân loại từng tin dưới đây. Trả JSON đúng dạng:
{"items":[{"i":<số thứ tự>,"topic":"<một trong: ${TOPICS.join(', ')}>","importance":<1-5>,"cluster":"<nhãn sự kiện tiếng Anh 3-6 từ>","keywords":["<3-5 thực thể/khái niệm>"]}]}

Thang importance:
5 = khẩn cấp hoặc tác động toàn cầu (chiến tranh, khủng hoảng tài chính, quyết định chính sách lớn bất ngờ, thảm họa lớn)
4 = quan trọng với kinh tế, kinh doanh khu vực/Việt Nam, hoặc ngành thể thao và đồ thể thao
3 = đáng biết: xu hướng, sản phẩm mới, phân tích có giá trị
2 = tin thường ngày ít giá trị
1 = giải trí, lá cải, quảng cáo, nội dung câu view

keywords: tên riêng (người, công ty, quốc gia, tổ chức) hoặc khái niệm ngắn, viết bằng tiếng Anh, chữ thường, nhất quán (ví dụ "federal reserve", "nike", "china", "tariffs", "pickleball").
cluster: các tin cùng một sự kiện phải cùng nhãn. Nếu tin thuộc sự kiện đã có trong danh sách sau thì dùng ĐÚNG nhãn đó:
${recentClusters.slice(0, 80).join(' | ') || '(chưa có)'}

TIN:
${items.map((it, i) => `[${i}] (${it.source}) ${it.title_orig}${it.snippet ? ' — ' + it.snippet.slice(0, 280) : ''}`).join('\n')}`;
}

export function summarizePrompt(items) {
  return `Bạn là biên tập viên tóm tắt tin cho ${READER}. Người đọc cần nắm tin trong 20 giây.
Với mỗi bài, viết bản tóm tắt 3 phần bằng tiếng Việt VÀ tiếng Anh. Trả JSON đúng dạng:
{"items":[{"i":<số thứ tự>,"title_vi":"...","title_en":"...",
"vi":{"what":"Chuyện gì: 1-2 câu nêu sự kiện chính","why":"Vì sao quan trọng với tôi: 1-2 câu về tác động tới người đọc (kinh doanh, marketing, ngành đồ thể thao, tiêu dùng, hoặc quyết định cá nhân)","details":["Chi tiết đáng nhớ: 2-4 ý ngắn, ưu tiên con số, tên riêng, mốc thời gian"]},
"en":{"what":"...","why":"...","details":["..."]}}]}

Quy tắc:
- Tiếng Việt tự nhiên, chính xác, giữ nguyên tên riêng; mỗi câu tối đa 35 từ.
- Bọc 1-3 từ khóa quan trọng nhất mỗi câu (tên người, tổ chức, con số, sự kiện) trong **hai dấu sao**.
- Chỉ dùng thông tin có trong văn bản, KHÔNG bịa. Văn bản ngắn thì "details" ít ý hơn.
- "why" phải cụ thể, không chung chung kiểu "đáng chú ý" hay "cần theo dõi".
- Nếu bài có phần "NGUỒN KHÁC" thì tổng hợp thông tin từ tất cả nguồn thành một bản tóm tắt chung.
- title_vi: tiêu đề tiếng Việt ngắn gọn, rõ nghĩa, không giật tít.

BÀI:
${items.map((it, i) => `### [${i}] ${it.source} — ${it.title_orig}\n${(it.text || it.snippet || '').slice(0, 4000)}${(it.others || []).length ? '\nNGUỒN KHÁC:\n' + it.others.map((o) => `- (${o.source}) ${o.title_orig}${o.snippet ? ': ' + o.snippet.slice(0, 300) : ''}`).join('\n') : ''}`).join('\n\n')}`;
}

const clean = (s) => (typeof s === 'string' ? s.trim() : '');
const list = (a, n) => (Array.isArray(a) ? a : []).map(clean).filter(Boolean).slice(0, n);
export function normalizeSummary(s = {}) {
  const what = clean(s.what || s.lead);
  return { what, why: clean(s.why || s.implication), details: list(s.details || [...(s.points || []), ...(s.numbers || [])], 5), lead: what };
}
export const normTopic = (t) => (TOPICS.includes(t) ? t : 'doi-song');
export const normImportance = (n) => Math.max(1, Math.min(5, Math.round(Number(n) || 2)));
