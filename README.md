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

## Triển khai production trên server

Quy trình theo server hiện tại: [docs/06-TRIEN-KHAI-PRODUCTION.md](docs/06-TRIEN-KHAI-PRODUCTION.md).

Dùng `compose.production.yml` riêng: không chạy Mailpit, không mount mã nguồn dev, PostgreSQL có volume riêng và ứng dụng chỉ mở cổng `18080` trên loopback của server. Kết nối tên miền HTTPS qua Cloudflare Tunnel hoặc reverse proxy hiện có; không chuyển tiếp trực tiếp cổng `18080` từ router.

```bash
cp .env.production.example .env.production
chmod 600 .env.production
openssl rand -hex 32  # chạy 4 lần, dùng 4 giá trị riêng cho DB_PASSWORD, SESSION_SECRET, ADMIN_PASSWORD, CHECKIN_PASSWORD
nano .env.production
docker compose --env-file .env.production -f compose.production.yml config --quiet
docker compose --env-file .env.production -f compose.production.yml up -d --build
docker compose --env-file .env.production -f compose.production.yml ps
curl -fsS http://127.0.0.1:18080/healthz
```

- Điền `BASE_URL` bằng URL HTTPS cố định thực tế. `APP_ENV=production` được ép trong Compose; secret phiên phải ≥ 32 ký tự, mật khẩu admin/checkin phải ≥ 10 ký tự và khác mật khẩu demo. Tạo `DB_PASSWORD` dạng hex để dùng an toàn trong `DATABASE_URL`. Đặt các giá trị này **trước lần khởi động đầu tiên**: tài khoản admin/checkin chỉ được tạo khi bảng users trống; đổi biến môi trường sau đó không đổi mật khẩu đã lưu.
- Điền SMTP thật của `act@viralsport.vn` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`); Compose sẽ từ chối khởi động nếu thiếu. Kiểm tra SPF/DKIM và gửi thử email thật trước khi công bố form. Với cổng 465 dùng `SMTP_SECURE=true`; với 587 thường dùng `false` (STARTTLS theo nhà cung cấp).
- Chép `Tai-lieu-Hoi-thao-25-12-2026.pdf` vào `data/tai-lieu/` trên server trước khi check-in. Thư mục này không nằm trong Git. PostgreSQL dùng volume của project `viral-sport-register-prod`; không dùng `docker compose down -v` trên dữ liệu thật.
- Cấu hình tunnel/reverse proxy trỏ đến `http://127.0.0.1:18080` nếu proxy chạy trên host. Nếu proxy nằm trong container mạng bridge, phải dùng địa chỉ mà container đó truy cập được; `localhost` trong container không phải localhost của host. Kiểm tra `https://<domain>/healthz`, rồi thử đăng ký → duyệt → nhận email QR → check-in → nhận PDF trước khi chia sẻ URL cho khách.
- WordPress: gắn nút/link tới form, hoặc nhúng `<iframe src="https://sukien.humanpsylab.com/" style="width:100%;min-height:1400px;border:0"></iframe>` sau khi URL thực tế đã hoạt động.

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
