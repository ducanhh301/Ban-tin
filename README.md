# Bản Tin Cá Nhân

App tin tức cá nhân, chạy tự động, chi phí 0đ: thu thập tin từ ~25 nguồn uy tín và các đối tượng theo dõi, AI phân loại, gộp tin trùng, tóm tắt Việt/Anh có highlight từ khóa, đẩy bản tin lúc 10:00 và 19:00, cảnh báo tin nóng theo hành vi đọc.

- Cài đặt: xem [HUONG-DAN-CAI-DAT.md](HUONG-DAN-CAI-DAT.md)
- `pipeline/` chạy trên GitHub Actions (`collect` mỗi giờ, `digest` 2 lần/ngày)
- `web/` là PWA tĩnh trên GitHub Pages; mở trực tiếp không cấu hình sẽ chạy chế độ xem thử với dữ liệu mẫu
- `supabase/schema.sql` là cơ sở dữ liệu
- `npm test` chạy kiểm thử logic và một lượt pipeline giả lập
