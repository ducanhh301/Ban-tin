// Tạo cặp khóa VAPID cho thông báo đẩy: node scripts/gen-vapid.js
import * as webpush from 'web-push';
const k = webpush.generateVAPIDKeys();
console.log('VAPID_PUBLIC_KEY=' + k.publicKey);
console.log('VAPID_PRIVATE_KEY=' + k.privateKey);
