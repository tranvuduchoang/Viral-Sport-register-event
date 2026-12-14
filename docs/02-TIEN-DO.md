# TIẾN ĐỘ & NHẬT KÝ

> Cập nhật sau MỖI bước. Ai (Claude/Codex) làm gì, khi nào, kết quả ra sao.
> Yêu cầu chi tiết: `docs/01-YEU-CAU.md`. Mẫu email: `docs/03-MAU-EMAIL.md`. API: `docs/04-API.md`.

## Checklist
### Giai đoạn 0 — Chốt yêu cầu
- [x] Đọc HTKH.pptx, đặt câu hỏi làm rõ (Claude, 03/12)
- [x] Khách hàng đồng ý toàn bộ đề xuất mặc định (03/12)
- [x] Ghi nhận yêu cầu vào docs/01-YEU-CAU.md (Claude, 03/12)
- [x] Soạn 6 mẫu email (Claude, 03/12) — **chờ khách duyệt nội dung**

### Giai đoạn 1 — Nền tảng (Claude)
- [x] Khởi tạo dự án Node + docker-compose (app, postgres, mailpit)
- [x] Schema DB + migration + seed tài khoản admin/checkin
- [x] Form đăng ký public + validate + giới hạn/hạn chót
- [x] Sinh QR + gửi email theo mẫu (hàng đợi email trong DB, tự thử lại 3 lần)
- [x] API admin: danh sách, duyệt/từ chối, khách mời (nhập/import), thống kê, xuất Excel
- [x] API check-in: quét token, tìm kiếm (không dấu), check-in thủ công, walk-in
- [x] Viết docs/04-API.md cho Codex
- [x] Kiểm thử tự động `app/test/smoke.mjs` — 32/32 đạt
- [x] README hướng dẫn chạy demo

### Giai đoạn 2 — Giao diện admin & check-in (Codex)
- [x] Trang admin: danh sách + lọc + duyệt hàng loạt
- [x] Trang thống kê
- [x] Trang khách mời BTC (nhập + import Excel)
- [x] Màn hình quét QR trên điện thoại + check-in thủ công + walk-in
- [x] Cấu hình tài liệu sau check-in, lọc email bỏ qua và kiểm tra kiểu force (Codex, 03/12)

### Giai đoạn 3 — Kiểm thử & bàn giao demo
- [x] Codex review chéo backend
- [x] Claude review UI (không dùng innerHTML → an toàn XSS; logic quét chống trùng 3s) + kiểm thử Chrome headless
- [x] Claude xử lý 11 phát hiện review của Codex (xem docs/05-REVIEW-CODEX.md, mục "Kết quả xử lý")
- [x] Test luồng đầu-cuối (đăng ký → duyệt → email → quét → tài liệu) — smoke 41/41
- [x] Tài liệu PDF đính kèm Email #6; vượt 14 MB → chỉ gửi link
- [ ] Test quét QR trên điện thoại thật — 03/12 khách đã mở giao diện trên điện thoại (OK), **chưa quét mã thật**
- [x] Hướng dẫn chạy demo (README)
- [x] Đưa mã nguồn và tài liệu dự án lên GitHub (Codex, 04/12)

### Giai đoạn 4 — Triển khai thật (sau khi có thông tin còn mở)
- [x] Chốt URL giai đoạn hiện tại `https://171.244.142.140:6005`; tên miền để sau (04/12)
- [x] Xác nhận FRPC báo `viral-sport-register start proxy success` trên cổng 6005; UFW đang chặn 6005 từ Internet (04/12)
- [x] Viết runbook production theo hai server hiện có (Codex, 04/12)
- [x] Chuyển FRP sang cổng nội bộ 6006; xin chứng chỉ IP và cấu hình Nginx HTTPS trên 6005; dry-run gia hạn đạt, timer systemd active (04/12). UFW 6005 vẫn chặn công khai.
- [ ] Nếu dùng tên miền về sau: cấu hình DNS A + Nginx HTTPS cho `sukien.humanpsylab.com`
- [x] Cấu hình Gmail cá nhân tạm thời bằng App Password và kiểm tra gửi email thật (04/12)
- [ ] Chuyển sang SMTP act@viralsport.vn (SPF/DKIM) khi có quyền truy cập hộp thư
- [ ] Deploy lên server, kiểm tra URL IP:6005 từ Internet và luồng thực tế; gắn WordPress khi có yêu cầu
- [ ] Nhập dữ liệu thật (3 tổ chức, hotline) — tài liệu PDF đã có
- [x] `.env` production: APP_ENV=production, SESSION_SECRET, mật khẩu mạnh; DB mới; chép `data/tai-lieu/` lên server (04/12)
- [x] Chuẩn bị Compose production riêng và hướng dẫn cấu hình an toàn (Codex, 04/12)

## Nhật ký
- **03/12/2026** — Claude: đọc HTKH.pptx; xác định Codex CLI có sẵn trong extension VS Code (`codex.exe` 0.173); Docker 28, Node 22 có sẵn. Khách đồng ý toàn bộ đề xuất. Tạo docs 01/02/03.
- **03/12/2026** — Claude: viết docs/04-API.md, AGENTS.md; giao Codex làm giao diện admin + check-in (chạy nền qua `codex exec`).
- **03/12/2026** — Claude: hoàn thành backend (Node 22 + Express + PostgreSQL 16 + Mailpit). Smoke test 32/32 đạt: đăng ký, trùng email, giới hạn → danh sách chờ, duyệt/từ chối, khách mời + hạn mức tổ chức, quét QR, check-in thủ công, force → tại chỗ, walk-in, email #1/#2/#6, thống kê, Excel. Nâng multer 1.x → 2.x (lỗ hổng bảo mật).
  - Quyết định kỹ thuật thêm: QR chứa `VSHT:<token ngẫu nhiên 24 ký tự>`; khách chưa duyệt nhưng có mặt → nhân viên "force" → chuyển thành khách tại chỗ (không tính vào 150); form `/tai-cho` gặp email đã đăng ký → hướng dẫn ra bàn đón tiếp (không tự check-in để tránh lạm dụng).
- **03/12/2026** — Codex: hoàn thành giao diện admin (tổng quan, danh sách/chi tiết, khách mời, cấu hình, tài khoản, email) và check-in di động (QR, tìm kiếm, tại chỗ) theo docs/04-API.md; đã kiểm tra cú pháp 7 module JS và đối chiếu ID HTML; chưa kiểm thử tích hợp vì backend chưa chạy.

- **03/12/2026** — Claude: tích hợp UI của Codex. Xử lý 2 đề xuất của Codex: (1) bổ sung `page/page_size` cho `/api/admin/emails` vào docs/04-API.md (backend đã trả sẵn); (2) **đã làm**: walk-in bắt buộc `consent` và lưu `consent_at` (cả form `/tai-cho` lẫn API), Guest trả thêm `consent_at`; sửa `checkin.js` gửi `consent: true`, bỏ bắt buộc kênh/nội dung quan tâm ở quầy cho nhanh.
- **03/12/2026** — Claude: nới giới hạn chống spam (đăng ký 60 / tại chỗ 300 lượt mỗi 10 phút / IP) vì khách dùng chung Wi-Fi hội trường có cùng IP. Smoke test 33/33. Kiểm thử UI bằng Chrome headless: 8 màn hình, không lỗi JS; camera, tìm kiếm không dấu, che SĐT hoạt động. Thêm `app/test/seed-demo.mjs` tạo dữ liệu demo.
- **03/12/2026** — Codex: review tĩnh backend, ghi 11 phát hiện (3 nghiêm trọng, 6 trung bình, 2 nhỏ) tại `docs/05-REVIEW-CODEX.md`; định dạng lại 5 HTML/2 CSS trong giao diện admin/check-in, sửa vùng bấm dòng khách, trạng thái ẩn nút camera và độ tương phản logo; kiểm tra cú pháp JS, cấu trúc HTML/CSS, không chạy smoke test ghi DB.
- **03/12/2026** — Codex: thêm quản lý tài liệu sau check-in tại Cấu hình (danh sách, cảnh báo dung lượng, tải lên, xoá, gửi bù), lọc và hiển thị lý do email `skipped`; xác nhận check-in gửi `force` boolean. Kiểm tra cú pháp JS và ID HTML; không gọi API ghi dữ liệu.
- **03/12/2026** — Khách hàng: duyệt 6 mẫu email (dùng luôn); tài liệu = HTKH.pptx gửi đính kèm, **gửi dạng PDF**; vượt giới hạn → gửi link; hosting chạy được Docker; hotline + dịch vụ email bổ sung sau; **đồng ý quy trình mới** cho khách tự đăng ký tại chỗ (hiện QR → nhân viên quét).
- **03/12/2026** — Claude: nén HTKH.pptx 25,4 MB → xuất PDF 3,9 MB (15 trang, nhúng Open Sans) vào `data/tai-lieu/`; pptx nén lưu `data/luu-tru/`. Thêm `lib/documents.js`, API `/api/admin/documents` (+ `/resend`), trang `/tai-lieu/:token` (chỉ khách đã check-in). Email #6: ≤ 14 MB đính kèm + link dự phòng, vượt → chỉ link.
- **03/12/2026** — Claude: sửa 11 phát hiện của Codex (fail-fast production, CSRF theo Origin, walk-in tự đăng ký không tự check-in, email lỗi thời → `skipped`, lease email, 409 kèm guest, force boolean, gửi bù tài liệu, câu chữ trang hoàn tất, SĐT VN, deadline 400). Test trình duyệt thật phát hiện helmet `Referrer-Policy: no-referrer` làm Chrome gửi `Origin: null` → chặn nhầm đăng nhập → đổi `same-origin`, thêm test. Dockerfile bỏ `--watch` (không hoạt động với bind mount trên Windows → sửa code phải `docker compose restart app`). Smoke 41/41.
- **03/12/2026** — Claude: kiểm thử UI quản lý tài liệu của Codex bằng Chrome (tải lên/xoá OK, không lỗi JS). ⚠️ Sự cố: script kiểm thử của Claude chọn sai nút và xoá nhầm file PDF thật → đã xuất lại từ `data/luu-tru/` (trùng khớp 4.112.881 byte, 15 trang, nhúng phông). Bài học: test thao tác xoá phải sao lưu trước và nhắm đúng phần tử.
- **03/12/2026** — Claude: chạy Cloudflare quick tunnel (container `demo-tunnel`, mạng `formngkskin_default` → `app:8080`) để khách hàng thử quét QR trên điện thoại. Tạo `.env` (từ .env.example) với `BASE_URL` = URL tunnel; bật `walkin_open`. ⚠️ URL tunnel đổi mỗi lần chạy → khi dừng tunnel phải đặt lại `BASE_URL=http://localhost:8080` và `docker compose up -d app`.
- **03/12/2026** — Khách hàng báo "đã thử xong". Claude: dừng tunnel (xoá container `demo-tunnel`), đặt lại `BASE_URL=http://localhost:8080` trong `.env`, khởi động lại app, tắt `walkin_open`. ⚠️ DB **không ghi nhận lượt check-in nào từ điện thoại** (HT-0013, KM-001 vẫn chưa check-in) → khách xác nhận: **chỉ xem giao diện trên điện thoại, chưa quét mã, không gặp lỗi**. Mục "Test trên điện thoại thật" CHƯA tick — cần một buổi quét thử thật (camera điện thoại + QR thật) trước 25/12.
- **04/12/2026** — Codex: commit và push mã nguồn cùng `docs/` lên `tranvuduchoang/Viral-Sport-register-event` theo yêu cầu. Giữ `.env`, `node_modules/`, `data/` ngoài Git; khi triển khai cần chép PDF trong `data/tai-lieu/` lên server như README hướng dẫn.
- **04/12/2026** — Codex: chuẩn bị `compose.production.yml` tách khỏi demo (không Mailpit/bind mount mã nguồn, app chỉ nghe trên loopback, DB volume riêng), mẫu `.env.production.example` và hướng dẫn production trong README. Chưa xác nhận tên miền, cấu hình tunnel/proxy và SMTP trên server; triển khai thật vẫn để mở.
- **04/12/2026** — Khách hàng: chọn URL production `https://sukien.humanpsylab.com`; Codex cập nhật yêu cầu và mẫu cấu hình. DNS công khai hiện ở Mắt Bão, tên miền gốc trỏ tới `171.244.142.140`; cấu hình FRP/Nginx và SMTP của `act@viralsport.vn` còn cần hoàn tất trước khi công bố.
- **04/12/2026** — Khách hàng: trên server công khai xác nhận FRPS cho phép 6000–6100, UFW chặn 6005/tcp từ Internet (IPv4/IPv6); FRPC trên home server thêm proxy `viral-sport-register` và log báo `start proxy success`. Codex viết `docs/06-TRIEN-KHAI-PRODUCTION.md` cho DNS/Nginx/HTTPS/SMTP; DNS, app và email thật chưa kiểm tra xong.
- **04/12/2026** — Khách hàng đổi ưu tiên: dùng IP `171.244.142.140:6005`, chưa cần tên miền. Codex cập nhật runbook theo HTTPS trên IP (Nginx 6005, FRP chuyển 6006); đã xác nhận ACME HTTP-01 từ Internet và cấp thành công chứng chỉ IP hết hạn 10/12. Chuyển FRP, Nginx HTTPS, gia hạn tự động, SMTP, app và luồng thực tế vẫn chờ kiểm tra.
- **04/12/2026** — Khách hàng xác nhận FRPC đã chuyển tuyến dự án sang 6006 và FRPS nghe trên 6006, 6005 trống; chọn tạm Gmail cá nhân `tranvuduchoanghoang@gmail.com` do chưa có quyền truy cập `act@viralsport.vn`. Codex cập nhật mẫu SMTP và hướng dẫn App Password; gửi email thật chưa được xác minh.
- **04/12/2026** — VPS đã có Nginx HTTPS nghe trên 6005, `nginx -t` đạt; UFW vẫn chặn 6005 và 6006 từ Internet. Khách hàng đã tạo Gmail App Password nhưng chưa điền lên home server. Codex cho chân thư email lấy `CONTACT_EMAIL` để không trỏ tới hộp thư `act@viralsport.vn` chưa sử dụng được; chưa kiểm tra gửi thật.
- **04/12/2026** — Home server đã tạo `.env.production` quyền 600, đặt 4 secret và App Password Gmail, chép PDF đúng SHA-256; Compose production khởi động app/DB, DB Healthy, `/healthz` tại 18080 trả OK. VPS xác nhận FRP 6006 và Nginx HTTPS 6005 đều trả OK nội bộ. UFW vẫn chặn công khai; SMTP gửi thật và luồng đăng ký chưa kiểm tra. Certbot dry-run đầu tiên bị dừng khi đang chờ ngẫu nhiên 313 giây; cần chạy lại với tùy chọn bỏ chờ, rồi tạo timer gia hạn.
- **04/12/2026** — Certbot dry-run lần hai với `--no-random-sleep-on-renew` báo tất cả gia hạn mô phỏng thành công. VPS đã tạo script gia hạn, service và timer systemd; timer `enabled`/`active`, service `Result=success`, `ExecMainStatus=0`. Cổng công khai 6005 vẫn chưa mở; SMTP và luồng thực tế chưa kiểm tra.
- **04/12/2026** — SMTP Gmail cá nhân đã xác thực và gửi email kiểm tra thành công; home server có bản sao lưu ban đầu (DB + PDF). VPS mở UFW 6005, vẫn chặn FRP 6006; từ Internet HTTPS `/healthz` và trang đăng ký trả 200 với chứng chỉ hợp lệ. Theo yêu cầu khách hàng, giữ nguyên địa chỉ `act@viralsport.vn` trên các trang công khai; chưa kiểm tra luồng đăng ký/QR/check-in.
- **14/12/2026** — Khách hàng yêu cầu 3 chỉnh sửa, Claude đã làm: (1) chân trang thêm "Đơn vị tổ chức:"; (2) tên khoa bỏ dấu phẩy → "Khoa Quản lý Thể dục Thể thao" ở form và cả 6 email (tên hội thảo "lĩnh vực thể dục, thể thao" giữ nguyên); (3) header các trang khách dùng dải logo đơn vị/đối tác từ `data/images/dvtt@300x.png` → `app/public/img/logo-don-vi-ngang.webp` (máy tính) và `logo-don-vi-doc.webp` (form trên điện thoại, xếp hàng). Đã dựng template và chụp trên Chrome ở 390/768/1366px, render đủ 6 email; chưa chạy smoke test vì Docker trên máy đang tắt. Đã đẩy lên nhánh `cap-nhat-logo-ten-don-vi`; **chưa gộp vào `main`, chưa đưa lên production.**
- **14/12/2026** — Claude: từ máy này, `https://171.244.142.140:6005` (cả `/healthz`) bị quá thời gian chờ, trong khi cổng 80 của cùng máy chủ vẫn trả lời. Chưa rõ do UFW/Nginx trên VPS hay do mạng tại đây chặn cổng 6005 → cần kiểm tra từ mạng khác (4G) và trên VPS.
- **14/12/2026** — Khách hàng đã gộp PR #1 và đưa lên production tại `https://event.viralsport.vn`. Claude kiểm tra từ Internet (chỉ xem + gửi form rỗng, không tạo dữ liệu): trang đăng ký, `/login`, `/healthz`, logo, CSS, chân trang đúng bản mới; HTTPS Let's Encrypt hạn 10/03/2027; `/admin`, `/checkin` bắt đăng nhập, API quản trị trả 401; `/tai-cho` đang đóng. **Lỗi cần sửa trên server:** `BASE_URL` vẫn là `https://171.244.142.140:6005` (địa chỉ này timeout từ máy kiểm tra) → link QR/tài liệu trong email sẽ trỏ sai; cần đổi thành `https://event.viralsport.vn` rồi khởi động lại. Chưa kiểm tra bên trong trang admin, gửi email và quét QR.
- **14/12/2026** — Claude: theo yêu cầu khách hàng, thêm lựa chọn "Báo chí" vào câu "Biết đến hội thảo qua kênh nào" (`app/src/constants.js`, dùng chung cho form online, tại chỗ, check-in, thống kê, Excel) để BTC bố trí chỗ riêng. Đã dựng form trên Chrome 390/1366px và kiểm tra hàm xác thực dữ liệu đạt; chưa chạy smoke test vì Docker đang tắt. Chưa đưa lên production.

## Đề xuất
- ~~Phân trang `/api/admin/emails`~~ — đã xử lý (03/12).
- ~~Lưu bằng chứng đồng ý khi đăng ký tại chỗ~~ — đã xử lý: `consent` bắt buộc, lưu `consent_at` (03/12).
