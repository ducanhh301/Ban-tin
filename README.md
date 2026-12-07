# Bản Tin Cá Nhân

Tự động gom tin từ ~30 nguồn uy tín, AI phân loại, gộp tin trùng, tóm tắt Việt/Anh có highlight từ khóa, bản tin 10:00 và 19:00, thông báo qua ntfy. Chi phí 0đ, chỉ dùng GitHub Actions + GitHub Pages + Gemini miễn phí.

- Cài đặt: [HUONG-DAN-CAI-DAT.md](HUONG-DAN-CAI-DAT.md)
- `pipeline/`: thu thập và tóm tắt, dữ liệu lưu ở nhánh `data`
- `pipeline/sources.js`: danh sách nguồn · `pipeline/config.js`: đối tượng theo dõi, topic ntfy
- `web/`: PWA, đọc `data/*.json`; bài lưu và lịch sử đọc nằm trên thiết bị
- `npm test`: kiểm thử logic và một lượt pipeline giả lập
