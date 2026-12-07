# Hướng dẫn cài đặt Bản Tin Cá Nhân (khoảng 15–20 phút, làm 1 lần)

Toàn bộ dùng gói miễn phí. Anh làm lần lượt 5 bước, mỗi bước chỉ cần copy/dán.
Giữ một file ghi chú tạm để dán các khóa (key) ở bước 1–3, dùng ở bước 4.

---

## Bước 1. Lấy khóa AI (2 phút)

1. Vào **https://aistudio.google.com/apikey**, đăng nhập Gmail → **Create API key** → copy. Đây là `GEMINI_API_KEY`.
2. (Nên làm, để dự phòng) Vào **https://console.groq.com/keys** → đăng nhập → **Create API Key** → copy. Đây là `GROQ_API_KEY`.

## Bước 2. Tạo cơ sở dữ liệu Supabase (5 phút)

1. Vào **https://supabase.com** → Sign in bằng GitHub hoặc email → **New project**.
   - Name: `ban-tin` · Region: **Southeast Asia (Singapore)** · đặt mật khẩu bất kỳ (không cần nhớ).
2. Khi project tạo xong: menu trái **SQL Editor** → **New query** → dán toàn bộ nội dung file `supabase/schema.sql` → **Run**. Thấy "Success" là xong.
3. Menu trái **Project Settings → API** (hoặc **API Keys**), copy 3 giá trị:
   - **Project URL** → `SUPABASE_URL`
   - **anon / publishable key** → `SUPABASE_ANON_KEY`
   - **service_role / secret key** → `SUPABASE_SERVICE_KEY` (khóa bí mật, không chia sẻ)

## Bước 3. Khóa thông báo đẩy (đã tạo sẵn)

Em đã tạo sẵn cặp khóa trong file `vapid-keys.txt` (trong thư mục dự án). Dùng 2 giá trị `VAPID_PUBLIC_KEY` và `VAPID_PRIVATE_KEY` ở bước 4.

## Bước 4. Đưa code lên GitHub (5 phút)

1. Vào **https://github.com/new**:
   - Repository name: `ban-tin` · chọn **Public** (bắt buộc để dùng GitHub Pages và chạy lịch tự động miễn phí không giới hạn. Code công khai nhưng **dữ liệu, bài lưu, hành vi đọc nằm trong Supabase và được khóa bằng đăng nhập**, không ai xem được).
   - Bấm **Create repository**.
   - *Nếu anh kết nối GitHub cho em, em sẽ tự tạo repo và đẩy code, anh bỏ qua mục 2 này.*
2. Ở trang repo vừa tạo, bấm **uploading an existing file** → kéo thả **toàn bộ nội dung** thư mục `ban-tin` (giải nén từ file zip, gồm cả thư mục ẩn `.github`) → **Commit changes**.
   - Mẹo: trên Mac, nhấn `Cmd + Shift + .` trong Finder để hiện thư mục `.github`.
3. Vào **Settings → Secrets and variables → Actions → New repository secret**, tạo lần lượt 7 secret:

| Tên secret | Giá trị |
|---|---|
| `SUPABASE_URL` | từ bước 2 |
| `SUPABASE_ANON_KEY` | từ bước 2 |
| `SUPABASE_SERVICE_KEY` | từ bước 2 |
| `GEMINI_API_KEY` | từ bước 1 |
| `GROQ_API_KEY` | từ bước 1 (nếu có) |
| `VAPID_PUBLIC_KEY` | từ bước 3 |
| `VAPID_PRIVATE_KEY` | từ bước 3 |

4. **Settings → Pages** → mục *Build and deployment* → Source: chọn **GitHub Actions**.
5. Tab **Actions** → nếu GitHub hỏi, bấm **I understand… enable them**.
6. Trong tab **Actions**, chọn **Đăng web app** → **Run workflow**. Sau ~1 phút, link app hiện ở kết quả, dạng `https://<tên-github>.github.io/ban-tin/`.

## Bước 5. Đăng nhập và cài app lên điện thoại (3 phút)

1. Quay lại Supabase → **Authentication → URL Configuration**:
   - **Site URL**: dán link app ở bước 4.6
   - **Redirect URLs**: thêm đúng link đó → Save.
2. Mở link app trên điện thoại → nhập email → mở email → bấm link đăng nhập.
3. **Quan trọng – khóa app chỉ cho anh**: Supabase → **Authentication → Sign In / Providers → Email** → tắt **Allow new users to sign up** → Save.
4. Cài lên màn hình chính:
   - **iPhone**: mở bằng **Safari** → nút Chia sẻ → **Thêm vào MH chính** → mở app từ icon mới.
   - **Android**: Chrome → menu ⋮ → **Cài đặt ứng dụng**.
5. Trong app: **Cài đặt → Bật thông báo**.

## Chạy thử ngay (không cần đợi tới 10:00)

Tab **Actions** → **Bản tin 10:00 và 19:00** → **Run workflow** (để tích "Gửi ngay") → khoảng 3–5 phút sau, app có bản tin đầu tiên và điện thoại nhận thông báo.

Từ đó trở đi mọi thứ chạy tự động: thu thập mỗi giờ (06:15–23:15), bản tin lúc 10:00 và 19:00.

---

## Khi cần điều chỉnh

- **Thêm/bớt người, công ty, từ khóa theo dõi**: ngay trong app, tab **Theo dõi**.
- **Thêm/bớt nguồn báo**: sửa file `pipeline/sources.js` trên GitHub (bấm biểu tượng bút chì) → Commit.
- **Xem lịch sử chạy hoặc lỗi**: tab **Actions** trên GitHub. Dấu ✗ đỏ nghĩa là lần chạy đó lỗi; lần sau sẽ tự thử lại.
- **Đổi model AI** (nếu Google đổi tên model): **Settings → Secrets and variables → Actions → Variables** → tạo biến `GEMINI_MODEL`, ví dụ `gemini-2.5-flash-lite`.

## Giới hạn cần biết

- Báo có paywall (FT, Economist) chỉ tóm tắt được từ tiêu đề và đoạn mô tả.
- Bài từ Google News (Reuters, AP, mục Theo dõi) chỉ tóm tắt từ tiêu đề và đoạn trích, vì link được chuyển hướng.
- Lịch chạy của GitHub đôi khi trễ 5–15 phút; bản tin được chốt sớm 20 phút để thông báo đến đúng giờ.
- Gói miễn phí của Gemini có thể dùng dữ liệu gửi lên (chỉ là tin tức công khai) để cải thiện sản phẩm Google.
