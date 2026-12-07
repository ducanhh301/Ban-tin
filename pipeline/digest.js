// Chạy lúc 09:45 và 18:45 (giờ VN): chốt bản tin, chờ đúng 10:00 / 19:00 rồi đẩy thông báo
import { db, q } from './lib/db.js';
import { sendPush } from './lib/push.js';
import { loadInterests } from './collect.js';
import { selectDigest } from './lib/logic.js';
import { vnNow, sleep } from './lib/util.js';

export async function digest({ wait = true } = {}) {
  const now = vnNow();
  const edition = now.hour < 15 ? 'sang' : 'toi';
  const id = `${now.date}-${edition}`;

  const last = await q(db.from('digests').select('created_at').order('created_at', { ascending: false }).limit(1));
  const since = last[0]?.created_at || new Date(Date.now() - 16 * 3600e3).toISOString();
  const candidates = await q(
    db.from('articles').select('id, topic, importance, keywords, follows, cluster_size, title_vi, summary_vi, published_at')
      .eq('status', 'ready').gt('created_at', since).limit(500)
  );
  const top = await loadInterests();
  const picked = selectDigest(candidates, top);
  console.log(`[digest] ${id}: ${candidates.length} ứng viên → ${picked.length} tin`);

  await q(db.from('digests').upsert({
    id, edition, article_ids: picked.map((a) => a.id), headline: picked[0]?.title_vi || null,
  }));

  // Đợi tới đúng giờ (tối đa 20 phút) để thông báo đến đúng 10:00 / 19:00
  const target = edition === 'sang' ? 10 : 19;
  const msLeft = ((target - now.hour) * 60 - now.minute) * 60e3;
  if (wait && msLeft > 0 && msLeft <= 20 * 60e3) {
    console.log(`[digest] chờ ${Math.round(msLeft / 60e3)} phút tới ${target}:00`);
    await sleep(msLeft);
  }

  const important = picked.filter((a) => a.importance >= 4).length;
  if (picked.length) {
    await sendPush({
      title: `${edition === 'sang' ? '☀️ Bản tin sáng' : '🌙 Bản tin tối'}: ${picked.length} tin${important ? ` · ${important} tin quan trọng` : ''}`,
      body: picked.slice(0, 2).map((a) => '• ' + a.title_vi).join('\n'),
      url: `./#/d/${id}`,
    }, { kind: 'digest' });
  }

  // Dọn dẹp mỗi tối: xóa tin > 90 ngày (trừ bài đã lưu), sự kiện > 180 ngày
  if (edition === 'toi') {
    const saved = (await q(db.from('saved').select('article_id'))).map((s) => s.article_id);
    let del = db.from('articles').delete().lt('created_at', new Date(Date.now() - 90 * 86400e3).toISOString());
    if (saved.length) del = del.not('id', 'in', `(${saved.map((s) => `"${s}"`).join(',')})`);
    await del;
    await db.from('events').delete().lt('ts', new Date(Date.now() - 180 * 86400e3).toISOString());
  }
  return { id, count: picked.length };
}
