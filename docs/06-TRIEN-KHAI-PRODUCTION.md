# Triển khai production — sukien.humanpsylab.com

> Trạng thái 04/12/2026: đã chuẩn bị Compose production và FRPC `viral-sport-register` đã báo `start proxy success` trên cổng 6005. Chưa xác nhận app chạy, DNS, HTTPS, SMTP hoặc luồng email thực tế. Không công bố form trước khi các bước kiểm tra cuối đạt.

## Sơ đồ kết nối

Trình duyệt → HTTPS `sukien.humanpsylab.com` → Nginx trên `171.244.142.140:443` → FRPS `127.0.0.1:6005` → FRPC trên home server → app `127.0.0.1:18080`.

- `frpc` trên home server dùng `network_mode: host`; proxy mới có `localIP = "127.0.0.1"`, `localPort = 18080`, `remotePort = 6005`.
- FRPS cho phép dải 6000–6100. UFW trên server công khai có quy tắc `DENY IN 6005/tcp` cho IPv4 và IPv6. Không thêm quy tắc `ALLOW` công khai cho 6005; Nginx truy cập qua loopback.
- Các proxy 6000–6003 đang phục vụ hệ thống khác. Restart FRPC làm các proxy hiện có gián đoạn ngắn; chỉnh Nginx mới không được thay server block của dịch vụ khác.

## 1. DNS tại Mắt Bão

Vào `id.matbao.net` → Tên miền → `humanpsylab.com` → Bản ghi DNS. Tạo **một** bản ghi A: Host `sukien`, giá trị `171.244.142.140`, TTL mặc định. Giữ nguyên bản ghi của tên miền gốc và các dịch vụ khác. Kiểm tra từ ngoài bằng `Resolve-DnsName sukien.humanpsylab.com -Type A` (Windows) hoặc `dig +short sukien.humanpsylab.com` (Linux). Chỉ chạy Certbot sau khi DNS trả đúng IP.

## 2. Ứng dụng trên home server

```bash
cd ~/Viral-Sport/Viral-Sport-register-event
git pull --ff-only
cp .env.production.example .env.production
chmod 600 .env.production
openssl rand -hex 32  # tạo bốn chuỗi riêng cho DB_PASSWORD, SESSION_SECRET, ADMIN_PASSWORD, CHECKIN_PASSWORD
nano .env.production
docker compose --env-file .env.production -f compose.production.yml config --quiet
docker compose --env-file .env.production -f compose.production.yml up -d --build
docker compose --env-file .env.production -f compose.production.yml ps
curl -fsS http://127.0.0.1:18080/healthz
```

`BASE_URL` phải là `https://sukien.humanpsylab.com`. Chỉ dùng SMTP thật của `act@viralsport.vn`; Compose production không có Mailpit và yêu cầu cấu hình SMTP. Tài khoản admin/checkin được tạo khi bảng `users` trống, nên đặt mật khẩu mạnh **trước lần khởi động đầu tiên**. Tải PDF hội thảo vào `data/tai-lieu/` trước khi cho check-in; thư mục này không có trong Git.

## 3. Nginx và HTTPS trên server công khai

Trước tiên kiểm tra từ server công khai: `ss -ltnp | grep ':6005\b'` phải thấy FRPS, và `curl -fsS http://127.0.0.1:6005/healthz` phải trả JSON `{ "ok": true }`. Từ máy ngoài, TCP tới `171.244.142.140:6005` phải bị chặn.

Tạo file mới `/etc/nginx/sites-available/sukien.humanpsylab.conf`:

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name sukien.humanpsylab.com;
    client_max_body_size 6m;

    location = /api/admin/documents {
        client_max_body_size 210m;
        proxy_pass http://127.0.0.1:6005;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        proxy_pass http://127.0.0.1:6005;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Sau khi ứng dụng và DNS sẵn sàng:

```bash
ln -s /etc/nginx/sites-available/sukien.humanpsylab.conf /etc/nginx/sites-enabled/sukien.humanpsylab.conf
nginx -t
systemctl reload nginx
certbot --nginx -d sukien.humanpsylab.com --redirect
certbot renew --dry-run
curl -fsS https://sukien.humanpsylab.com/healthz
```

Certbot sẽ bổ sung cấu hình TLS/redirect vào server block mới. Nếu `nginx -t` không đạt, không reload và sửa file mới trước. Kiểm tra `https://sukien.humanpsylab.com` từ mạng ngoài.

## 4. Email và xác nhận trước khi mở đăng ký

MX của `viralsport.vn` hiện trỏ tới Google; cần xác nhận hộp thư `act@viralsport.vn` và quyền SMTP. Nếu dùng Google Workspace SMTP, cấu hình `smtp.gmail.com:465`, `SMTP_SECURE=true`, `SMTP_USER=act@viralsport.vn`, `SMTP_PASS` là mật khẩu ứng dụng (không gửi vào chat hoặc Git). Kiểm tra SPF/DKIM của domain gửi và gửi thử ra hộp thư ngoài.

Thử luồng với dữ liệu thử có kiểm soát: đăng ký → email nhận đơn → admin duyệt → email QR → quét check-in thật bằng điện thoại → email #6 có PDF/link. Chỉ công bố URL cho khách khi các bước này đạt. Thiết lập sao lưu PostgreSQL và `data/tai-lieu/` trước khi nhận dữ liệu thật; không dùng `docker compose down -v` với volume production.
