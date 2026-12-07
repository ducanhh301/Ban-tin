// Chạy lúc 09:40 và 18:40 (giờ VN): chốt bản tin, chờ đúng 10:00 / 19:00 rồi gửi thông báo
import { load, save } from './lib/store.js';
import { notify } from './lib/notify.js';
import { SITE_URL } from './config.js';
import { selectDigest } from './lib/logic.js';
import { vnNow, sleep } from './lib/util.js';

export async function digest({ wait = true } = {}) {
  const now = vnNow();
  const edition = now.hour < 15 ? 'sang' : 'toi';
  const id = `${now.date}-${edition}`;
  const digests = load('digests', []).filter((d) => d.id !== id);
  const since = digests[0]?.created_at || new Date(Date.now() - 16 * 3600e3).toISOString();
  const used = new Set(digests.slice(0, 2).flatMap((d) => d.article_ids));
  const candidates = load('articles', []).filter((a) => a.created_at > since && !used.has(a.id));
  const picked = selectDigest(candidates, []);
  console.log(`[digest] ${id}: ${candidates.length} ứng viên → ${picked.length} tin`);

  digests.unshift({ id, edition, created_at: new Date().toISOString(), article_ids: picked.map((a) => a.id), headline: picked[0]?.title_vi || null });
  save('digests', digests.slice(0, 28));
  return { id, edition, picked, wait };
}

// Gửi thông báo sau khi trang web đã cập nhật (gọi ở bước cuối của workflow)
export async function announce({ wait = true } = {}) {
  const now = vnNow();
  const d = load('digests', [])[0];
  if (!d || !d.article_ids.length) return;
  const target = d.edition === 'sang' ? 10 : 19;
  const msLeft = ((target - now.hour) * 60 - now.minute) * 60e3;
  if (wait && msLeft > 0 && msLeft <= 25 * 60e3) {
    console.log(`[digest] chờ ${Math.round(msLeft / 60e3)} phút tới ${target}:00`);
    await sleep(msLeft);
  }
  const arts = load('articles', []);
  const top = d.article_ids.slice(0, 2).map((x) => arts.find((a) => a.id === x)?.title_vi).filter(Boolean);
  const important = d.article_ids.filter((x) => (arts.find((a) => a.id === x)?.importance || 0) >= 4).length;
  await notify({
    title: `${d.edition === 'sang' ? 'Bản tin sáng' : 'Bản tin tối'}: ${d.article_ids.length} tin${important ? ` · ${important} tin quan trọng` : ''}`,
    body: top.map((t) => '• ' + t).join('\n'),
    url: `${SITE_URL}#/d/${d.id}`,
  });
}
