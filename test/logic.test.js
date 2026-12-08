import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interestScores, topInterests, shouldAlert, findDuplicate, selectDigest, matchFollows, normalizeSummary, normalizeKnowledge } from '../pipeline/lib/logic.js';

const now = Date.parse('2026-12-04T10:00:00Z');
const kw = new Map([['a', ['nike', 'pickleball']], ['b', ['fed']]]);

test('điểm quan tâm: lưu bài nặng hơn mở bài, có suy giảm theo thời gian', () => {
  const ev = [
    { article_id: 'a', action: 'save', value: 0, ts: '2026-12-04T09:00:00Z' },
    { article_id: 'b', action: 'open', value: 0, ts: '2026-11-20T09:00:00Z' },
  ];
  const s = interestScores(ev, kw, [], now);
  assert.ok(s.get('pickleball') > 3.9);
  assert.ok(s.get('fed') < 0.6 && s.get('fed') > 0.4);
});

test('từ khóa bị tắt không được tính', () => {
  const s = interestScores([{ article_id: 'a', action: 'save', ts: '2026-12-04T09:00:00Z' }], kw, ['nike'], now);
  assert.equal(s.has('nike'), false);
});

test('cảnh báo: khẩn cấp luôn báo, giờ yên tĩnh và giới hạn ngày được tôn trọng', () => {
  const top = [['pickleball', 5]];
  const base = { vnHour: 14, alertsToday: 0 };
  assert.equal(shouldAlert({ importance: 5, keywords: [] }, top, base), true);
  assert.equal(shouldAlert({ importance: 4, keywords: ['pickleball'] }, top, base), true);
  assert.equal(shouldAlert({ importance: 4, keywords: ['oil'] }, top, base), false);
  assert.equal(shouldAlert({ importance: 3, keywords: ['pickleball'] }, top, base), false);
  assert.equal(shouldAlert({ importance: 5, keywords: [] }, top, { vnHour: 23, alertsToday: 0 }), false);
  assert.equal(shouldAlert({ importance: 5, keywords: [] }, top, { vnHour: 14, alertsToday: 3 }), false);
});

test('gộp tin trùng theo nhãn sự kiện hoặc tiêu đề giống nhau', () => {
  const recent = [{ id: 'x', title_orig: 'Fed cuts interest rates by half point in surprise move', cluster: 'Fed surprise rate cut' }];
  assert.equal(findDuplicate({ title_orig: 'Something else', cluster: 'fed surprise rate cut' }, recent)?.id, 'x');
  assert.equal(findDuplicate({ title_orig: 'Fed cuts interest rates by half point, surprising markets', cluster: '' }, recent)?.id, 'x');
  assert.equal(findDuplicate({ title_orig: 'Nike launches pickleball shoes', cluster: 'Nike pickleball launch' }, recent), undefined);
});

test('chọn bản tin: ưu tiên quan trọng, giới hạn mỗi chủ đề', () => {
  const c = Array.from({ length: 12 }, (_, i) => ({ id: 'k' + i, topic: 'kinh-te', importance: 3 }))
    .concat([{ id: 'u', topic: 'chinh-tri', importance: 5 }, { id: 'low', topic: 'the-thao', importance: 2 }, { id: 'f', topic: 'the-thao', importance: 2, follows: ['Pickleball'] }]);
  const out = selectDigest(c, []);
  assert.equal(out[0].id, 'u');
  assert.equal(out.filter((a) => a.topic === 'kinh-te').length, 8);
  assert.ok(out.find((a) => a.id === 'f'));
  assert.ok(!out.find((a) => a.id === 'low'));
});

test('khớp đối tượng theo dõi', () => {
  assert.deepEqual(matchFollows('Federal Reserve signals pause', [{ label: 'Fed', query: 'Federal Reserve' }, { label: 'Nike' }]), ['Fed']);
});

test('chuẩn hóa tóm lược đủ cấu trúc, chấp nhận cả định dạng cũ', () => {
  const n = normalizeSummary({ what: ' x ', intro: 'mở', body: ['t1', '', 't2'], conclusion: 'kết', why: 'y', lessons: ['bh'], details: ['a', '', 'b'] });
  assert.deepEqual(n, { what: 'x', intro: 'mở', body: ['t1', 't2'], conclusion: 'kết', why: 'y', lessons: ['bh'], details: ['a', 'b'], lead: 'x' });
  const o = normalizeSummary({ lead: 'x', points: ['a'], numbers: ['1'], implication: 'y' });
  assert.equal(o.what, 'x'); assert.equal(o.why, 'y'); assert.deepEqual(o.details, ['a', '1']); assert.deepEqual(o.body, []);
});
test('nhánh tri thức: dùng danh sách cố định, dự phòng theo chủ đề', () => {
  assert.equal(normalizeKnowledge({ branch: 'Ngành thể thao', concepts: ['Tài Trợ', '**x**'] }).branch, 'Ngành thể thao');
  assert.deepEqual(normalizeKnowledge({ branch: 'Ngành thể thao', concepts: ['Tài Trợ', '**x**'] }).concepts, ['tài trợ', 'x']);
  assert.equal(normalizeKnowledge({ branch: 'lạ' }, 'kinh-te').branch, 'Kinh tế vĩ mô');
});
