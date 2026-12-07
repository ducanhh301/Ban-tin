# Cài đặt Bản Tin (5 phút)

**1. Lấy khóa AI miễn phí**
Vào https://aistudio.google.com/apikey → **Create API key** → copy.

**2. Dán khóa vào GitHub**
Vào https://github.com/ducanhh301/ban-tin/settings/secrets/actions/new
- Name: `GEMINI_API_KEY`
- Secret: dán khóa vừa copy → **Add secret**

**3. Bật trang web**
Vào https://github.com/ducanhh301/ban-tin/settings/pages → mục **Source** chọn **GitHub Actions**.

**4. Nhận thông báo trên điện thoại**
Cài app **ntfy** (App Store / Google Play) → bấm **+** → nhập topic `bantin-9099efacd51d` → **Subscribe**.

Xong. App ở **https://ducanhh301.github.io/ban-tin/** (mở bằng Safari/Chrome → "Thêm vào màn hình chính").

---

Tự động: thu thập tin mỗi giờ (06:15–23:15), bản tin lúc 10:00 và 19:00, tin khẩn báo ngay (tối đa 3 lần/ngày, không báo 22:00–07:00).

Muốn chạy ngay một bản tin: https://github.com/ducanhh301/ban-tin/actions/workflows/pipeline.yml → **Run workflow** → **Run workflow**.

Tùy chọn: thêm secret `GROQ_API_KEY` (lấy ở https://console.groq.com/keys) làm AI dự phòng khi Gemini hết lượt.
