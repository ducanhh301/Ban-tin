// Cấu hình chung. Muốn đổi đối tượng theo dõi: sửa FOLLOWS rồi commit (hoặc nhắn Claude).
export const SITE_URL = process.env.SITE_URL || 'https://ducanhh301.github.io/Ban-tin/';
export const NTFY_TOPIC = process.env.NTFY_TOPIC || 'bantin-9099efacd51d';

// Người, tổ chức, từ khóa luôn được tìm tin riêng (qua Google News) và gắn nhãn @
export const FOLLOWS = [
  { label: 'Fed', query: 'Federal Reserve' },
  { label: 'Pickleball', query: 'pickleball' },
  { label: 'Bóng chuyền', query: 'volleyball' },
  { label: 'Cầu lông', query: 'badminton BWF' },
];
