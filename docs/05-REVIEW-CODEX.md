# Review chéo backend — Codex, 03/12/2026

Phạm vi: đọc tĩnh `app/src/**`, đối chiếu `docs/01-YEU-CAU.md` và `docs/04-API.md`. Các kịch bản dưới đây được suy ra từ đường đi trong mã; chưa chạy thử thao tác ghi dữ liệu trên DB demo.

## 1. Nghiêm trọng — Có thể khởi động production với mật khẩu và khóa phiên demo

- **File:dòng:** `app/src/config.js:9-15`, `app/src/server.js:41-48`.
- **Mô tả:** Thiếu `SESSION_SECRET`, `ADMIN_PASSWORD` hoặc `CHECKIN_PASSWORD` thì mã tự dùng khóa phiên và mật khẩu demo. Cờ `isProduction` được tính nhưng không chặn khởi động và không được dùng ở nơi khác trong `app/src`.
- **Kịch bản lỗi:** Triển khai container với `NODE_ENV=production` nhưng sót biến môi trường; tài khoản `admin/admin123` vẫn được seed trên DB mới, cookie phiên được ký bằng chuỗi công khai trong mã.
- **Đề xuất sửa:** Fail fast khi production thiếu khóa phiên mạnh và mật khẩu bootstrap; chỉ cho phép mặc định demo ở môi trường local. Có kế hoạch đổi mật khẩu tài khoản đã seed từ demo trước khi mở internet.

## 2. Nghiêm trọng — Thiếu bảo vệ CSRF cho API và form dùng cookie phiên

- **File:dòng:** `app/src/server.js:41-51`, `app/src/routes/admin.js:50-75`, `app/src/routes/checkin.js:21-29`.
- **Mô tả:** Các route ghi dữ liệu dựa trên cookie `sid`, nhận cả body URL-encoded, không xác minh CSRF token hoặc `Origin`/ `Referer`. `SameSite=Lax` không ngăn request từ origin khác nhưng cùng site, ví dụ WordPress `viralsport.vn` và subdomain sự kiện dự kiến.
- **Kịch bản lỗi:** Admin đang đăng nhập mở một trang cùng site có form tự gửi tới `/api/admin/guests/reject` hoặc `/api/admin/invited`; trình duyệt gửi kèm cookie và server thực hiện thao tác.
- **Đề xuất sửa:** Bắt buộc CSRF token cho thao tác ghi hoặc kiểm tra `Origin` đúng origin đích, kể cả form đăng xuất. Không dựa riêng vào `SameSite`.

## 3. Nghiêm trọng — Cổng tự đăng ký tại chỗ có thể bị gọi từ ngoài địa điểm

- **File:dòng:** `app/src/routes/public.js:55-69`, `app/src/lib/guests.js:183-194`.
- **Mô tả:** Khi `walkin_open=true`, `POST /tai-cho` không cần xác thực hay bằng chứng khách đang ở bàn đón tiếp; mỗi request hợp lệ tạo khách `approved` và `checked_in_at`, đồng thời xếp email #6. Chỉ có hạn mức theo IP 300/10 phút.
- **Kịch bản lỗi:** Người biết URL gửi form từ xa trong ngày sự kiện, làm tăng số check-in và tạo hàng loạt email/hồ sơ khách giả dù chưa đến hội trường.
- **Đề xuất sửa:** Giữ luồng khách tự quét QR tại bàn nhưng cấp mã/QR có thời hạn ngắn tại địa điểm, kiểm tra mã phía server trước khi check-in; thêm giám sát và cơ chế đóng nhanh cổng tại chỗ.

## 4. Trung bình — Email hàng đợi không kiểm tra lại trạng thái tương ứng trước khi gửi

- **File:dòng:** `app/src/lib/guests.js:199-230`, `app/src/lib/mailer.js:43-59`.
- **Mô tả:** Duyệt và từ chối chỉ xếp mẫu email vào hàng đợi. Worker lấy trạng thái khách hiện tại nhưng không kiểm tra mẫu `confirm` còn hợp lệ với `approved`; cũng không loại email `reject` cũ khi khách được duyệt lại.
- **Kịch bản lỗi:** Admin duyệt rồi từ chối trước khi worker gửi; khách vẫn nhận email xác nhận kèm QR (sau đó URL QR không còn hoạt động), hoặc nhận hai thông điệp trái nhau.
- **Đề xuất sửa:** Gắn phiên bản/quyết định trạng thái vào job và hủy job lỗi thời, hoặc xác minh điều kiện trạng thái ngay trước `sendMail`; quy định rõ thứ tự gửi khi trạng thái đổi nhanh.

## 5. Trung bình — Có thể gửi email trùng sau crash hoặc khi nhiều app instance khởi động

- **File:dòng:** `app/src/lib/mailer.js:66-85`, `app/src/lib/mailer.js:108-112`.
- **Mô tả:** `sendMail` và đánh dấu `sent` là hai thao tác tách rời. Startup đưa *mọi* job `sending` về `queued`, kể cả job một instance khác đang gửi.
- **Kịch bản lỗi:** SMTP đã nhận thư nhưng app dừng trước dòng 85; khởi động lại gửi thêm một bản. Nếu scale hai container, instance mới có thể reset job instance cũ đang xử lý.
- **Đề xuất sửa:** Dùng lease/owner và thời điểm hết hạn cho job; chỉ thu hồi job quá hạn. Gắn định danh gửi ổn định để đối soát hoặc khử trùng lặp ở nhà cung cấp email nếu hỗ trợ. Ghi rõ bảo đảm gửi ít nhất một lần.

## 6. Trung bình — Trùng email đồng thời ở quầy có thể trả 409 thiếu `guest`

- **File:dòng:** `app/src/lib/guests.js:117-120`, `app/src/lib/guests.js:183-194`, `app/src/routes/checkin.js:27-32`.
- **Mô tả:** `createWalkin` kiểm tra email trước `INSERT`; hai request đồng thời có thể cùng thấy chưa tồn tại. Request thua ràng buộc unique được `insertGuest` đổi thành `EMAIL_EXISTS` nhưng không gắn `guest`. Route trả `guest: undefined`, trái hợp đồng API.
- **Kịch bản lỗi:** Hai nhân viên nhập cùng khách gần như đồng thời; nhân viên thứ hai nhận lỗi trùng email nhưng giao diện không có hồ sơ để chuyển sang check-in hiện có.
- **Đề xuất sửa:** Sau khi transaction lỗi unique đã rollback, truy vấn lại khách theo email và trả `guest` đã serialize cho nhánh 409.

## 7. Trung bình — `force: "false"` vẫn chuyển khách thành walk-in

- **File:dòng:** `app/src/routes/checkin.js:21-25`, `app/src/lib/guests.js:257-269`.
- **Mô tả:** Route ép `force` bằng `!!req.body.force`, nên chuỗi `"false"` là `true`. Server chấp nhận body URL-encoded ở `server.js:50`.
- **Kịch bản lỗi:** Client gửi `force=false` dưới dạng form hoặc một tích hợp mới gửi chuỗi; hồ sơ `pending`/`rejected` bị đổi thành `walkin/approved` và check-in thay vì trả `not_approved`.
- **Đề xuất sửa:** Chỉ chấp nhận boolean `true`/`false` theo JSON schema; nếu hỗ trợ form thì parse chuỗi tường minh và từ chối giá trị khác.

## 8. Trung bình — Email tài liệu có thể được đánh dấu đã gửi mà không có link

- **File:dòng:** `app/src/lib/emails.js:140-151`, `app/src/lib/mailer.js:43-60`, `app/src/lib/guests.js:252-270`.
- **Mô tả:** Check-in luôn xếp email #6; khi `docs_url` trống, email chỉ nói sẽ gửi tài liệu sau. Worker vẫn ghi `docs_sent_at`, không có đường tự động gửi bù khi admin bổ sung link. Đây là rủi ro vận hành thực tế vì link đang là placeholder theo yêu cầu.
- **Kịch bản lỗi:** Khách check-in khi link chưa được cấu hình; họ nhận thư không có link tải, admin điền link sau đó nhưng khách này không được tự gửi thư mới.
- **Đề xuất sửa:** Tách email cảm ơn và email tài liệu, hoặc giữ job tài liệu đến khi link hợp lệ; cung cấp lệnh gửi bù chỉ cho khách chưa nhận link, tránh gửi trùng.

## 9. Trung bình — Trang hoàn tất báo email đã gửi ngay khi mới xếp hàng

- **File:dòng:** `app/src/views/register-done.ejs:7-13`, `app/src/lib/guests.js:137-152`, `app/src/lib/guests.js:183-195`, `app/src/lib/mailer.js:76-94`.
- **Mô tả:** Đăng ký chỉ ghi job `queued` trong DB rồi trả trang thành công; trang nói “đã gửi” email xác nhận/tài liệu. Worker có thể gửi muộn hoặc thất bại sau ba lần thử.
- **Kịch bản lỗi:** SMTP mất kết nối ngày sự kiện, khách tại chỗ được báo tài liệu đã tới email nhưng không có thư; nhân viên không biết cần kiểm tra hàng đợi lỗi.
- **Đề xuất sửa:** Trang chỉ nói hệ thống đã ghi nhận và sẽ gửi email; hiển thị trạng thái gửi thực hoặc cảnh báo vận hành khi `email_queue` có job `failed`.

## 10. Nhỏ — Kiểm tra số điện thoại không bảo đảm là số Việt Nam

- **File:dòng:** `app/src/lib/validate.js:17-27`.
- **Mô tả:** Sau chuẩn hóa, biểu thức thứ hai chấp nhận bất kỳ 8–15 chữ số, kể cả `12345678`, không có tiền tố Việt Nam.
- **Kịch bản lỗi:** Form lưu số không phải số VN dù yêu cầu trường này chuẩn hóa số VN; tìm kiếm/check-in bằng SĐT sau đó khó đối chiếu.
- **Đề xuất sửa:** Quy định rõ các đầu số VN được nhận (di động/cố định) và kiểm tra sau chuẩn hóa; nếu cần khách quốc tế, bổ sung lựa chọn mã quốc gia riêng.

## 11. Nhỏ — Deadline không hợp lệ trả lỗi 500 thay vì lỗi cấu hình 400

- **File:dòng:** `app/src/settings.js:29-35`, `app/src/server.js:83-93`.
- **Mô tả:** `new Date(value).toISOString()` chạy trước `VALIDATORS.registration_deadline`; chuỗi ngày sai gây `RangeError` không có `status`, middleware trả 500.
- **Kịch bản lỗi:** Admin nhập deadline sai định dạng; giao diện nhận “Có lỗi hệ thống” thay vì báo giá trị không hợp lệ.
- **Đề xuất sửa:** Kiểm tra `Date.parse` trước khi gọi `toISOString`, rồi trả `INVALID_SETTINGS` 400.

---

## Kết quả xử lý — Claude, 03/12/2026
Claude đã đối chiếu code: cả 11 phát hiện đều đúng, đã sửa toàn bộ. Smoke test 41/41 + kiểm thử trình duyệt thật (Chrome headless) không lỗi.

| # | Xử lý |
|---|---|
| 1 | `APP_ENV=production` → `assertProductionConfig()` từ chối khởi động nếu SESSION_SECRET < 32 ký tự/giá trị demo, mật khẩu admin/checkin < 10 ký tự/demo, BASE_URL không https. |
| 2 | Middleware kiểm tra `Origin`/`Referer` cho mọi POST/PUT/PATCH/DELETE → 403 `BAD_ORIGIN`. Đổi `Referrer-Policy` thành `same-origin` (mặc định `no-referrer` làm Chrome gửi `Origin: null` → chặn nhầm đăng nhập; phát hiện nhờ test trình duyệt thật). |
| 3 | Khách **tự** đăng ký ở `/tai-cho` không còn tự check-in: màn hình hiện QR → nhân viên quét mới check-in & gửi tài liệu. Nhân viên nhập ở quầy vẫn check-in ngay. |
| 4 | Worker kiểm tra lại trạng thái trước khi gửi (`staleReason`); email lỗi thời → trạng thái `skipped` + lý do. |
| 5 | Lease `locked_at` 10 phút; chỉ thu hồi job `sending` quá hạn. Bảo đảm gửi ít nhất một lần (đã ghi chú trong code). |
| 6 | Nhánh 409 của `/api/checkin/walkin` truy vấn lại khách theo email nếu thiếu `guest`. |
| 7 | `force` chỉ nhận boolean JSON; giá trị khác → 400. |
| 8 | `docs_sent_at` chỉ ghi khi email thực sự có tài liệu/link; thêm `POST /api/admin/documents/resend` gửi bù. Tài liệu nay là file PDF đính kèm nên rủi ro thấp hơn. |
| 9 | Trang hoàn tất đổi thành "sẽ được gửi trong ít phút"; walk-in tự đăng ký không còn hứa "đã gửi". |
| 10 | SĐT: VN `0[235789]xxxxxxxx` (10 số) hoặc quốc tế bắt buộc `+mã quốc gia`. |
| 11 | Kiểm tra `Date.parse` trước `toISOString` → 400 `INVALID_SETTINGS`. |
