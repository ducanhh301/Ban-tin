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
// Chỉ gộp khi cùng một sự kiện: cùng cụm VÀ đăng cách nhau không quá 8 giờ.
// Diễn biến mới của một câu chuyện kéo dài (vd. trả đũa sau vụ không kích hôm trước) thành bài mới, không bị chìm vào bài cũ.
export const SAME_EVENT_HOURS = 8;
export function findDuplicate(item, recent) {
  const label = (item.cluster || '').toLowerCase().trim();
  const tk = tokens(item.title_orig);
  const t = Date.parse(item.published_at || '') || Date.now();
  const near = (r) => Math.abs(t - (Date.parse(r.published_at || r.created_at || '') || t)) <= SAME_EVENT_HOURS * 3600e3;
  return recent.find(
    (r) => near(r) && ((label && r.cluster && r.cluster.toLowerCase().trim() === label) || jaccard(tk, tokens(r.title_orig)) >= 0.5)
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

const READER = 'một người đi làm tại Việt Nam, tư duy chiến lược, dựa trên dữ liệu, đọc tin để mở mang kiến thức và phát triển bản thân (kiến thức, kinh nghiệm, cơ hội, tư duy, con đường phát triển), quan tâm kinh tế, chính trị, kinh doanh, công nghệ, thể thao, xu hướng mới';

export function classifyPrompt(items, recentClusters) {
  return `Bạn là biên tập viên tin tức phục vụ ${READER}.
Phân loại từng tin dưới đây. Trả JSON đúng dạng:
{"items":[{"i":<số thứ tự>,"topic":"<một trong: ${TOPICS.join(', ')}>","importance":<1-5>,"cluster":"<nhãn sự kiện tiếng Anh 3-6 từ>","keywords":["<3-5 thực thể/khái niệm>"],"vn":<true nếu tin trực tiếp về Việt Nam: chính sách, kinh tế, doanh nghiệp, thị trường, thể thao, xã hội trong nước>}]}

Thang importance:
5 = khẩn cấp hoặc tác động toàn cầu (chiến tranh, khủng hoảng tài chính, quyết định chính sách lớn bất ngờ, thảm họa lớn)
4 = quan trọng với kinh tế, kinh doanh khu vực/Việt Nam, hoặc có giá trị lớn về kiến thức và cơ hội phát triển cá nhân; chính sách, số liệu kinh tế, thị trường, doanh nghiệp lớn của Việt Nam thường ở mức 4
3 = đáng biết: xu hướng, sản phẩm mới, phân tích có giá trị
2 = tin thường ngày ít giá trị
1 = giải trí, lá cải, quảng cáo, nội dung câu view

keywords: tên riêng (người, công ty, quốc gia, tổ chức) hoặc khái niệm ngắn, viết bằng tiếng Anh, chữ thường, nhất quán (ví dụ "federal reserve", "nike", "china", "tariffs", "pickleball").
cluster: các tin cùng một sự kiện phải cùng nhãn. Nếu tin thuộc sự kiện đã có trong danh sách sau thì dùng ĐÚNG nhãn đó:
${recentClusters.slice(0, 80).join(' | ') || '(chưa có)'}

TIN:
${items.map((it, i) => `[${i}] (${it.source}) ${it.title_orig}${it.snippet ? ' — ' + it.snippet.slice(0, 280) : ''}`).join('\n')}`;
}

export const BRANCHES = ['Kinh tế vĩ mô', 'Tài chính & đầu tư', 'Chính trị & địa chính trị', 'Chiến lược kinh doanh', 'Marketing & thương hiệu', 'Bán lẻ & thương mại điện tử', 'Công nghệ & AI', 'Ngành thể thao', 'Sản phẩm & đổi mới', 'Lãnh đạo & quản trị', 'Xã hội & lối sống'];

export function summarizePrompt(items) {
  return `Bạn là biên tập viên viết bản tóm lược có chiều sâu cho ${READER}.
Người đọc muốn hiểu trọn vẹn câu chuyện trong 1-2 phút mà không cần mở bài gốc: rút gọn nhưng mạch lạc, đủ bối cảnh, diễn biến và kết quả, rõ nguyên nhân.
Với mỗi bài, viết bằng tiếng Việt VÀ tiếng Anh. Trả JSON đúng dạng:
{"items":[{"i":<số thứ tự>,"title_vi":"...","title_en":"...",
"vi":{
 "what":"Một câu tóm gọn nhất: chuyện gì xảy ra (dùng cho danh sách tin)",
 "intro":"2-3 câu đặt bối cảnh: ai, ở đâu, khi nào, vì sao chuyện này xuất hiện bây giờ",
 "body":["3-5 đoạn, mỗi đoạn 2-3 câu, theo trình tự logic: diễn biến chính, số liệu, phát biểu/quan điểm các bên, nguyên nhân"],
 "conclusion":"1-2 câu: kết quả, bước tiếp theo hoặc điều còn bỏ ngỏ",
 "why":"2-3 câu theo góc nhìn PHÁT TRIỂN CÁ NHÂN: bài này mở ra kiến thức, kinh nghiệm, trải nghiệm, cơ hội hay cách tư duy nào cho bản thân người đọc; ảnh hưởng gì tới con đường phát triển, kỹ năng nên trau dồi, quyết định cá nhân. Tuyệt đối không viết theo góc nhìn doanh nghiệp hay một công ty cụ thể",
 "lessons":["1-3 bài học phát triển cá nhân (về kiến thức, kinh nghiệm, tư duy, cách ra quyết định, cơ hội, con đường phát triển), viết thành câu khái quát một cá nhân áp dụng được cho bản thân, không phải bài học cho doanh nghiệp"],
 "details":["3-5 ý ngắn: con số, tên riêng, mốc thời gian, trích dẫn"]
},
"en":{ cùng các khóa như trên, bằng tiếng Anh },
"knowledge":{"branch":"<một trong: ${BRANCHES.join(' | ')}>","concepts":["2-4 khái niệm/kiến thức cốt lõi bằng tiếng Việt, chữ thường, ngắn gọn, tổng quát để nối với bài khác (ví dụ: lãi suất, chuỗi cung ứng, định giá sản phẩm, tài trợ thể thao)"]}}]}

Quy tắc:
- KHÔNG mở đầu bất kỳ đoạn nào bằng nhãn kiểu "MỞ:", "THÂN:", "KẾT:", "Ý nghĩa:", "Bài học:"; viết thẳng nội dung.
- "why" và "lessons" không lặp lại ý của nhau: "why" nói bài này mở ra điều gì cho bản thân, "lessons" là nguyên tắc rút ra áp dụng được.
- Tiếng Việt tự nhiên, mạch lạc, chính xác; giữ nguyên tên riêng; giải thích ngắn thuật ngữ khó trong ngoặc.
- Bọc 1-3 từ khóa quan trọng mỗi đoạn (tên người, tổ chức, con số, sự kiện) trong **hai dấu sao**.
- Chỉ dùng thông tin có trong văn bản, KHÔNG bịa số liệu. Nếu văn bản ngắn: viết ngắn hơn nhưng vẫn đủ các phần, có thể dùng kiến thức nền phổ biến để giải thích bối cảnh và ghi rõ đó là bối cảnh.
- "why" và "lessons" luôn theo góc nhìn phát triển cá nhân của người đọc, không nhắc doanh nghiệp/công ty của người đọc; phải cụ thể, tránh câu sáo rỗng như "đáng chú ý", "cần theo dõi".
- Nếu bài có phần "NGUỒN KHÁC" thì tổng hợp tất cả nguồn thành một bài chung, nêu chỗ các nguồn khác nhau nếu có.
- title_vi: tiêu đề tiếng Việt ngắn gọn, rõ nghĩa, không giật tít.

BÀI:
${items.map((it, i) => `### [${i}] ${it.source} — ${it.title_orig}\n${(it.text || it.snippet || '').slice(0, 6000)}${(it.others || []).length ? '\nNGUỒN KHÁC:\n' + it.others.map((o) => `- (${o.source}) ${o.title_orig}${o.snippet ? ': ' + o.snippet.slice(0, 300) : ''}`).join('\n') : ''}`).join('\n\n')}`;
}

const LABEL_RE = /^\s*(?:\*\*)?(?:MỞ(?: ĐẦU)?|THÂN(?: BÀI)?|KẾT(?: LUẬN)?|Ý NGHĨA(?: VỚI TÔI)?|BÀI HỌC(?: RÚT RA)?|CHI TIẾT(?: ĐÁNG NHỚ)?|INTRO|BODY|CONCLUSION|WHY IT MATTERS(?: TO ME)?|LESSONS?|KEY DETAILS)(?:\*\*)?\s*[:：]\s*/iu;
const clean = (s) => (typeof s === 'string' ? s.trim().replace(LABEL_RE, '') : '');
const list = (a, n) => (Array.isArray(a) ? a : []).map(clean).filter(Boolean).slice(0, n);
export function normalizeSummary(s = {}) {
  const what = clean(s.what || s.lead);
  return {
    what,
    intro: clean(s.intro),
    body: list(s.body, 6),
    conclusion: clean(s.conclusion),
    why: clean(s.why || s.implication),
    lessons: list(s.lessons, 4),
    details: list(s.details || [...(s.points || []), ...(s.numbers || [])], 6),
    lead: what,
  };
}
export function normalizeKnowledge(k = {}, topic) {
  const fallback = { 'kinh-te': 'Kinh tế vĩ mô', 'chinh-tri': 'Chính trị & địa chính trị', 'kinh-doanh': 'Chiến lược kinh doanh', 'the-thao': 'Ngành thể thao', 'cong-nghe': 'Công nghệ & AI', 'doi-song': 'Xã hội & lối sống' };
  return {
    branch: BRANCHES.includes(k.branch) ? k.branch : fallback[topic] || 'Xã hội & lối sống',
    concepts: list(k.concepts, 5).map((c) => c.toLowerCase().replace(/\*/g, '')),
  };
}
export const normTopic = (t) => (TOPICS.includes(t) ? t : 'doi-song');
export const normImportance = (n) => Math.max(1, Math.min(5, Math.round(Number(n) || 2)));
