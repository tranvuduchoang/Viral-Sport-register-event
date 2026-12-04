# Hệ thống đăng ký & check-in — Hội thảo khoa học 25/12/2026

Đăng ký online → BTC duyệt → email xác nhận kèm QR → quét QR tại sự kiện → tự gửi tài liệu qua email.
Tài liệu dự án: [docs/01-YEU-CAU.md](docs/01-YEU-CAU.md) · [docs/02-TIEN-DO.md](docs/02-TIEN-DO.md) · [docs/03-MAU-EMAIL.md](docs/03-MAU-EMAIL.md) · [docs/04-API.md](docs/04-API.md)

## Chạy demo trên máy (Docker)
```bash
cp .env.example .env        # (tuỳ chọn) chỉnh cấu hình
docker compose up -d --build
```
| Địa chỉ | Dùng cho |
|---|---|
| http://localhost:8080 | Form đăng ký (khách) |
| http://localhost:8080/login | Đăng nhập BTC — `admin / admin123`, `checkin / checkin123` |
| http://localhost:8080/admin | Quản trị: duyệt, khách mời, thống kê, xuất Excel |
| http://localhost:8080/checkin | Màn hình quét QR cho nhân viên (dùng trên điện thoại) |
| http://localhost:8080/tai-cho | Form đăng ký tại chỗ (mở trong Cấu hình → "Mở đăng ký tại chỗ") |
| http://localhost:8025 | **Mailpit** — xem mọi email hệ thống gửi (demo, không gửi ra ngoài) |

## Thử quét QR bằng điện thoại thật
Camera trên trình duyệt điện thoại **bắt buộc HTTPS**. Cách nhanh nhất là dùng Cloudflare Tunnel (không cần tài khoản):
```bash
docker run --rm -it --network host cloudflare/cloudflared:latest tunnel --url http://localhost:8080
# hoặc cài cloudflared rồi: cloudflared tunnel --url http://localhost:8080
```
Lấy URL dạng `https://xxxx.trycloudflare.com`, điền vào `BASE_URL` trong `.env` (để link trong email đúng), rồi `docker compose up -d`.
Mở URL đó trên điện thoại → `/login` → tài khoản `checkin` → tab Quét QR.

Sửa code trong `app/src` → `docker compose restart app` (không tự nạp lại trên Windows).

## Kiểm thử tự động
```bash
node app/test/smoke.mjs     # chạy trên DB demo; tạo dữ liệu thử
```
Xoá sạch dữ liệu demo: `docker compose down -v && docker compose up -d`.

## Tài liệu gửi sau check-in
- Đặt file vào `data/tai-lieu/` (hoặc tải lên ở trang Cấu hình). Mọi file trong thư mục được **đính kèm** Email #6.
- Tổng > 14 MB → tự động **chỉ gửi link tải** `/tai-lieu/<mã khách>` (chỉ mở được sau khi check-in).
- Bản hiện tại: `Tai-lieu-Hoi-thao-25-12-2026.pdf` (3,9 MB, xuất từ HTKH.pptx 25,4 MB đã nén ảnh; bản pptx nén lưu ở `data/luu-tru/`). Thư mục `data/` không nằm trong git → khi triển khai phải chép thư mục này lên server.

## Chuyển sang chạy thật
1. `.env`: `APP_ENV=production`, `BASE_URL=https://sukien.viralsport.vn`, `SESSION_SECRET` ngẫu nhiên ≥ 32 ký tự, `ADMIN_PASSWORD`/`CHECKIN_PASSWORD` ≥ 10 ký tự. Thiếu hoặc còn giá trị demo → app **từ chối khởi động** (có chủ đích). Dùng DB mới (không dùng lại DB demo có tài khoản admin123).
2. SMTP của act@viralsport.vn (ví dụ Google Workspace: `smtp.gmail.com:465`, `SMTP_SECURE=true`, App Password). Kiểm tra SPF/DKIM để email không vào Spam.
3. Bỏ service `mailpit` và mount `volumes` dev trong `docker-compose.yml`; đặt sau reverse proxy HTTPS.
4. WordPress: gắn nút/link tới form, hoặc nhúng `<iframe src="https://sukien.viralsport.vn/" style="width:100%;min-height:1400px;border:0"></iframe>`.

## Cấu trúc
```
app/src/          backend Node.js + Express (Claude)
  lib/guests.js   nghiệp vụ: đăng ký, duyệt, giới hạn 150/50, check-in
  lib/emails.js   6 mẫu email · lib/mailer.js hàng đợi gửi mail (tự thử lại)
  routes/         public, auth, admin API, check-in API
  views/          trang công khai (EJS)
app/public/admin    giao diện quản trị (Codex)
app/public/checkin  màn hình check-in (Codex)
```
