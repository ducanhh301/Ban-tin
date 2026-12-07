import * as webpush from 'web-push';
import { db, q } from './db.js';

export async function sendPush(payload, { kind, articleId } = {}) {
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
    console.warn('[push] chưa cấu hình VAPID, bỏ qua');
    return 0;
  }
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'https://github.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
  const subs = await q(db.from('push_subscriptions').select('endpoint, sub'));
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification(s.sub, JSON.stringify(payload), { TTL: 6 * 3600, urgency: kind === 'alert' ? 'high' : 'normal' });
      sent++;
    } catch (e) {
      console.warn('[push] lỗi', e.statusCode, e.body);
      if (e.statusCode === 404 || e.statusCode === 410) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
    }
  }
  await db.from('notifications').insert({ kind: kind || 'digest', article_id: articleId || null, title: payload.title });
  console.log(`[push] "${payload.title}" → ${sent}/${subs.length} thiết bị`);
  return sent;
}
