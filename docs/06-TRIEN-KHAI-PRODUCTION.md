# Triển khai production — IP 171.244.142.140:6005

> Trạng thái 04/12/2026: khách chọn IP:port trước, chưa dùng tên miền. Chứng chỉ Let's Encrypt cho IP đã cấp, hết hạn 10/12/2026. FRP đã chuyển sang 6006; Nginx HTTPS nghe trên 6005 và UFW cho phép 6005 từ Internet, vẫn chặn 6006. Ứng dụng production và DB đã chạy; kiểm tra health và trang đăng ký từ Internet đạt, Certbot dry-run thành công, timer systemd active. SMTP Gmail đã gửi email kiểm tra thành công; bản sao lưu DB/PDF ban đầu đã có. Còn kiểm thử luồng đăng ký/QR/check-in và tự động hóa sao lưu trước khi công bố form cho khách.

## Sơ đồ kết nối

Trình duyệt → HTTPS 171.244.142.140:6005 → Nginx trên VPS → FRPS 127.0.0.1:6006 → FRPC trên home server → ứng dụng 127.0.0.1:18080.

- FRPS dùng Docker host network và cho phép dải 6000–6100. Các cổng 6000–6003 đang phục vụ dịch vụ khác.
- FRPC dùng Docker host network. Chỉ proxy viral-sport-register cần chuyển remotePort từ 6005 sang 6006; localIP là 127.0.0.1, localPort là 18080.
- Trên VPS, UFW phải chặn 6006 từ Internet. Cổng 6005 chỉ được mở sau khi Nginx đã phục vụ HTTPS và cấu hình hợp lệ.
- Chứng chỉ IP có hạn khoảng 6 ngày; gia hạn tự động và reload Nginx là điều kiện vận hành bắt buộc. Certbot host 2.9.0 quá cũ cho IP; dùng image Docker certbot/certbot:v5.10.0 và thư mục riêng để không ảnh hưởng chứng chỉ tên miền đang chạy.

## 1. Ứng dụng trên home server

Chạy sau khi đã có App Password của Gmail cá nhân và bốn secret mạnh. Không dùng Mailpit cho production.

~~~bash
cd ~/Viral-Sport/Viral-Sport-register-event
git pull --ff-only
test -e .env.production || cp .env.production.example .env.production
chmod 600 .env.production
openssl rand -hex 32  # chạy 4 lần, đặt riêng cho DB_PASSWORD, SESSION_SECRET, ADMIN_PASSWORD, CHECKIN_PASSWORD
nano .env.production
mkdir -p data/tai-lieu
~~~

BASE_URL phải là https://171.244.142.140:6005. Đặt mật khẩu admin/checkin mạnh trước lần khởi động đầu: tài khoản chỉ được tạo khi bảng users trống; đổi biến môi trường sau đó không đổi mật khẩu đã lưu. Chép PDF hội thảo vào data/tai-lieu/ trên home server vì thư mục này không nằm trong Git. Từ PowerShell tại thư mục dự án trên Windows, sau khi FRP hoạt động:

~~~powershell
scp -P 6000 "data\tai-lieu\Tai-lieu-Hoi-thao-25-12-2026.pdf" nathan@171.244.142.140:/home/nathan/Viral-Sport/Viral-Sport-register-event/data/tai-lieu/
~~~

Trên home server, kiểm tra file có 4.112.881 byte và SHA-256 là 0398C51480AAFCF56BDF7E7D04AD33D7ACEFF7EAC075C0603D1FBB825F37F9D1.

Sau khi đã điền SMTP Gmail và chép PDF, chạy trên home server:

~~~bash
cd ~/Viral-Sport/Viral-Sport-register-event
sha256sum data/tai-lieu/Tai-lieu-Hoi-thao-25-12-2026.pdf
docker compose --env-file .env.production -f compose.production.yml config --quiet
docker compose --env-file .env.production -f compose.production.yml up -d --build
docker compose --env-file .env.production -f compose.production.yml ps
curl -fsS http://127.0.0.1:18080/healthz
~~~

## 2. Xác thực IP và chứng chỉ trên VPS

Đã tạo server block HTTP riêng tại /etc/nginx/sites-available/viral-sport-ip-acme.conf cho đường /.well-known/acme-challenge/ và webroot /var/www/letsencrypt-viral-ip. Từ ngoài đã xác nhận HTTP 200 cho file probe. Giữ server block này để Certbot gia hạn.

Chứng chỉ thật đã cấp bằng Certbot 5.10.0 với webroot và preferred-profile shortlived. Các thư mục trên host:

- /etc/letsencrypt-viral-ip → /etc/letsencrypt trong container
- /var/lib/letsencrypt-viral-ip → /var/lib/letsencrypt trong container
- /var/log/letsencrypt-viral-ip → /var/log/letsencrypt trong container
- /var/www/letsencrypt-viral-ip → cùng đường dẫn trong container

Kiểm tra chứng chỉ và SAN:

~~~bash
openssl x509 -in /etc/letsencrypt-viral-ip/live/171.244.142.140/fullchain.pem -noout -dates -ext subjectAltName
~~~

Phải thấy IP Address:171.244.142.140. Không đưa privkey.pem vào Git hoặc chat.

## 3. Chuyển FRP sang 6006

Trên VPS:

~~~bash
ufw deny 6006/tcp
ufw status | grep 6006
~~~

Trên home server, chỉ sửa remotePort của khối name = "viral-sport-register" trong ~/frpc/frpc.toml thành 6006. Kiểm tra TOML trước khi restart:

~~~bash
cd ~/frpc
python3 -c 'import tomllib; tomllib.load(open("frpc.toml","rb")); print("TOML OK")'
sudo docker compose restart frpc
~~~

Restart FRPC có thể ngắt SSH qua proxy 6000 trong thời gian ngắn. Kết nối lại, kiểm tra log:

~~~bash
cd ~/frpc
sudo docker compose logs --tail=20 frpc
~~~

Trên VPS, lệnh sau phải cho thấy FRPS giữ 6006 và 6005 trống:

~~~bash
ss -ltnp | grep -E ':(6005|6006)\b'
~~~

## 4. Nginx HTTPS trên 6005

Chỉ thêm file mới /etc/nginx/sites-available/viral-sport-ip-https.conf trên VPS sau khi FRPS đã nhả 6005 và chứng chỉ ở mục 2 hợp lệ:

~~~nginx
server {
    listen 6005 ssl;
    server_name 171.244.142.140;

    ssl_certificate /etc/letsencrypt-viral-ip/live/171.244.142.140/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt-viral-ip/live/171.244.142.140/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    client_max_body_size 6m;

    proxy_set_header Host $http_host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    location = /api/admin/documents {
        client_max_body_size 210m;
        proxy_pass http://127.0.0.1:6006;
    }

    location / {
        proxy_pass http://127.0.0.1:6006;
    }
}
~~~

Kích hoạt và kiểm tra trước khi reload:

~~~bash
ln -s /etc/nginx/sites-available/viral-sport-ip-https.conf /etc/nginx/sites-enabled/viral-sport-ip-https.conf
nginx -t
systemctl reload nginx
ss -ltnp | grep ':6005\b'
~~~

Nếu nginx -t lỗi thì không reload. Trên VPS, kiểm tra HTTPS và đường app khi app đã chạy: curl -fsS https://171.244.142.140:6005/healthz. Nếu nhận 502, kiểm tra curl -fsS http://127.0.0.1:6006/healthz rồi kiểm tra app ở home server.

Chỉ sau khi HTTPS hoạt động trên VPS, đổi UFW:

~~~bash
ufw delete deny 6005/tcp
ufw allow 6005/tcp
ufw status | grep -E '6005|6006'
~~~

Từ máy ngoài, kiểm tra https://171.244.142.140:6005/healthz có chứng chỉ hợp lệ và trả JSON {"ok":true}; cổng 6006 không truy cập được từ Internet. Không dùng -k để bỏ qua kiểm tra chứng chỉ trong bước xác nhận.

## 5. Gia hạn chứng chỉ tự động

Tạo script /usr/local/sbin/renew-viral-sport-ip-cert trên VPS:

~~~sh
#!/bin/sh
set -eu
/usr/bin/docker run --rm \
  -v /etc/letsencrypt-viral-ip:/etc/letsencrypt \
  -v /var/lib/letsencrypt-viral-ip:/var/lib/letsencrypt \
  -v /var/log/letsencrypt-viral-ip:/var/log/letsencrypt \
  -v /var/www/letsencrypt-viral-ip:/var/www/letsencrypt-viral-ip \
  certbot/certbot:v5.10.0 renew --non-interactive --no-random-sleep-on-renew
/usr/sbin/nginx -t
/usr/bin/systemctl reload nginx
~~~

Đặt quyền chmod 700 /usr/local/sbin/renew-viral-sport-ip-cert. Tạo service /etc/systemd/system/viral-sport-ip-cert.service:

~~~ini
[Unit]
Description=Renew Viral Sport IP certificate
Requires=docker.service
Wants=network-online.target
After=network-online.target docker.service nginx.service

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/renew-viral-sport-ip-cert
~~~

Tạo timer /etc/systemd/system/viral-sport-ip-cert.timer:

~~~ini
[Unit]
Description=Check Viral Sport IP certificate twice daily

[Timer]
OnCalendar=*-*-* 03:15:00
OnCalendar=*-*-* 15:15:00
RandomizedDelaySec=30m
Persistent=true

[Install]
WantedBy=timers.target
~~~

~~~bash
systemctl daemon-reload
systemctl enable --now viral-sport-ip-cert.timer
systemctl start viral-sport-ip-cert.service
systemctl status viral-sport-ip-cert.timer --no-pager
journalctl -u viral-sport-ip-cert.service -n 30 --no-pager
docker run --rm \
  -v /etc/letsencrypt-viral-ip:/etc/letsencrypt \
  -v /var/lib/letsencrypt-viral-ip:/var/lib/letsencrypt \
  -v /var/log/letsencrypt-viral-ip:/var/log/letsencrypt \
  -v /var/www/letsencrypt-viral-ip:/var/www/letsencrypt-viral-ip \
  certbot/certbot:v5.10.0 renew --dry-run --no-random-sleep-on-renew
~~~

Chỉ coi gia hạn hoàn tất khi dry-run thành công và timer đang active. Theo dõi hạn bằng lệnh openssl ở mục 2.

Tùy chọn --no-random-sleep-on-renew bỏ thời gian chờ ngẫu nhiên của Certbot; timer bên trên đã có RandomizedDelaySec để giãn lịch. Lần dry-run đầu tiên bị dừng trong khi Certbot đang chờ 313 giây, nên chưa được tính là đạt.

## 6. Email, dữ liệu và kiểm tra trước khi công bố

Khách hàng tạm dùng tranvuduchoanghoang@gmail.com vì chưa có quyền truy cập act@viralsport.vn. App Password đã được tạo; đặt 16 ký tự không có khoảng trắng vào SMTP_PASS trong .env.production trên home server, không gửi vào Git/chat. Mẫu cấu hình đã dùng smtp.gmail.com:465, SMTP_SECURE=true, SMTP_USER, MAIL_FROM và CONTACT_EMAIL cùng địa chỉ Gmail. Kiểm tra gửi thật ra một hộp thư ngoài. Khi có quyền với act@viralsport.vn, đổi SMTP_USER, SMTP_PASS, MAIL_FROM, CONTACT_EMAIL theo dịch vụ của hộp thư và kiểm tra SPF/DKIM.

Gmail cá nhân có giới hạn khoảng 500 email/ngày và có thể tạm chặn gửi khi vượt ngưỡng; nhiều đợt email đăng ký/duyệt/nhắc lịch/check-in dồn vào một ngày có thể vượt hạn mức. Theo dõi nhật ký email của ứng dụng; trước khi mời số lượng lớn, nên chuyển sang dịch vụ gửi thư phù hợp với lưu lượng thực tế.

Thử luồng với dữ liệu thử có kiểm soát: đăng ký → email nhận đơn → admin duyệt → email QR → quét check-in bằng camera điện thoại → email #6 có PDF/link. Chỉ công bố URL cho khách khi các bước này đạt. Sao lưu PostgreSQL và data/tai-lieu/ trước khi nhận dữ liệu thật; không dùng docker compose down -v với volume production.

Tên miền sukien.humanpsylab.com được hoãn; không cần đổi DNS hoặc các site Nginx hiện có để dùng IP:port.
