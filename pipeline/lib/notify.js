// Thông báo qua ntfy.sh: miễn phí, không cần tài khoản. Điện thoại cài app ntfy và đăng ký topic.
import { NTFY_TOPIC } from '../config.js';

export async function notify({ title, body, url, urgent = false }) {
  if (process.env.NTFY_DISABLED) return false;
  try {
    const res = await fetch('https://ntfy.sh/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        topic: NTFY_TOPIC, title, message: body || ' ', click: url,
        priority: urgent ? 4 : 3, tags: [urgent ? 'rotating_light' : 'newspaper'],
      }),
    });
    console.log(`[ntfy] "${title}" → ${res.status}`);
    return res.ok;
  } catch (e) {
    console.warn('[ntfy] lỗi', e.message);
    return false;
  }
}
