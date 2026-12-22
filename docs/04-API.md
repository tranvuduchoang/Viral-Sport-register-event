# HỢP ĐỒNG API (backend: Claude — giao diện: Codex)

Base URL: cùng origin với app (mặc định `http://localhost:8080`). Mọi API trả JSON.
Xác thực: cookie phiên (đăng nhập ở `/login`). Gọi `fetch(url, { credentials: 'same-origin' })`.
Lỗi: HTTP 4xx/5xx với body `{ "error": "Thông báo tiếng Việt", "code": "MA_LOI" }`.
- `401 UNAUTHENTICATED` → chuyển hướng `/login?next=<trang hiện tại>`
- `403 FORBIDDEN` → không đủ quyền

Ngày giờ: chuỗi ISO 8601 (UTC). Giao diện hiển thị theo giờ `Asia/Ho_Chi_Minh`.

## Trang giao diện & phạm vi file
| URL | Quyền | File (Codex sở hữu) |
|---|---|---|
| `/admin` (tổng quan / thống kê) | admin | `app/public/admin/index.html` |
| `/admin/guests` (danh sách, lọc, duyệt) | admin | `app/public/admin/guests.html` |
| `/admin/invited` (khách mời BTC, tổ chức, import) | admin | `app/public/admin/invited.html` |
| `/admin/settings` (cấu hình, tài khoản, nhật ký email) | admin | `app/public/admin/settings.html` |
| `/checkin` (quét QR / tìm kiếm / đăng ký tại chỗ) | checkin, admin | `app/public/checkin/index.html` |

JS/CSS dùng chung: `app/public/admin/*.js`, `app/public/admin/*.css`, `app/public/checkin/*`. Server tự phục vụ các trang này (đã kiểm tra đăng nhập & quyền trước khi trả HTML).
Thư viện quét QR: `/vendor/html5-qrcode.min.js` (global `Html5Qrcode`). Logo: `/img/logo-ush.png`, `/img/logo-viralsport.png`.
Không dùng framework build (không React/Vite). JS thuần ES2020, có thể dùng `<script type="module">`. Không gọi CDN ngoài (trừ khi thật cần, ghi rõ lý do).

## Kiểu dữ liệu

### Guest
```json
{
  "id": 12,
  "code": "HT-0012",                 // HT- (public), KM- (invited), TC- (walkin)
  "type": "public",                  // public | invited | walkin
  "status": "approved",              // pending | approved | rejected | waitlist
  "salutation": "Ông",               // Ông | Bà
  "full_name": "Nguyễn Văn A",
  "organization": "Trường ĐH ...",   // Đơn vị công tác
  "position": "Giảng viên",          // Chức vụ
  "phone": "0901234567",            // khách mời BTC có thể "" (từ 22/12/2026)
  "email": "a@example.com",          // khách mời BTC có thể null = chưa có email → không gửi được thư
  "channels": ["Facebook", "Khác"],
  "channel_other": "Hội nhóm Zalo",
  "interests": ["Mô hình khởi nghiệp, vườn ươm, Living Lab và hệ sinh thái Tứ giác"],
  "interest_other": null,
  "inviter_org": { "id": 1, "name": "Tổ chức A" },   // chỉ với invited, còn lại null
  "note": null,                      // ghi chú nội bộ của BTC
  "consent_at": "...",               // thời điểm khách đồng ý xử lý dữ liệu cá nhân (null với khách mời BTC)
  "created_at": "...", "approved_at": "...", "rejected_at": null,
  "checked_in_at": null, "checkin_method": null,      // qr | manual | walkin
  "checked_in_by": null,             // username nhân viên
  "reminder_sent_at": null
}
```
Hằng số lựa chọn: `GET /api/options` (không cần đăng nhập) →
`{ "salutations": [...], "channels": [...], "interests": [...] }`.

## Xác thực
- `GET /api/me` → `{ "id", "username", "display_name", "role": "admin"|"checkin" }` hoặc 401
- `POST /logout` → xoá phiên, redirect `/login`

## API Admin (role `admin`) — tiền tố `/api/admin`

### Khách
- `GET /guests?type=&status=&org_id=&checked_in=true|false&q=&page=1&page_size=50&sort=created_at|-created_at|full_name|checked_in_at`
  → `{ "items": [Guest], "total": 123, "page": 1, "page_size": 50 }`
  `q` tìm trong họ tên / email / SĐT / đơn vị / mã.
- `GET /guests/:id` → `{ "guest": Guest, "emails": [EmailLog] }`
- `PATCH /guests/:id` body: các trường sửa được (`salutation, full_name, organization, position, phone, email, note, inviter_org_id`) → `{ "guest": Guest }`
- `DELETE /guests/:id` → `{ "ok": true }`
- `POST /guests/approve` body `{ "ids": [1,2,3] }` → `{ "results": [{ "id": 1, "ok": true } | { "id": 2, "ok": false, "error": "Đã đủ 150 khách" }] }`
  (chỉ áp dụng cho type `public`; kiểm tra giới hạn 150 trong transaction; gửi Email #2)
- `POST /guests/reject` body `{ "ids": [...], "send_email": true }` → như trên (gửi Email #3 nếu `send_email` và cấu hình cho phép)
- `POST /guests/:id/resend` body `{ "template": "confirm"|"invite"|"received"|"reminder"|"docs" }` → `{ "ok": true }`
  (409 `NO_EMAIL` nếu khách chưa có email)
- `POST /guests/:id/undo-checkin` → `{ "guest": Guest }`

### Khách mời BTC
- `POST /invited` body `{ salutation, full_name, organization?, position?, phone?, email?, inviter_org_id, note?, send_email?: true }` → `{ "guest": Guest }`
  (tự động `approved`, kiểm tra giới hạn 50 & hạn mức tổ chức; gửi Email #4 **nếu có email**).
  Từ 22/12/2026: `organization`, `position`, `phone`, `email` của khách mời được để trống (khách không nhận thư/QR, check-in thủ công theo tên).
  `PATCH /guests/:id` với khách mời cũng cho phép để trống các trường này.
- `GET /invited/template.xlsx` → file mẫu import
- `POST /invited/import` multipart: `file` (.xlsx), `send_email` ("true"/"false"),
  `dry_run` ("true" = chỉ kiểm tra, không tạo khách / không gửi thư; mặc định "false"),
  `default_org_id` (id tổ chức mời dùng cho dòng để trống cột "Tổ chức mời"; tuỳ chọn)
  → `{ "dry_run": false, "total": 71, "valid": 65, "created": 65, "without_email": 40,
       "skipped": [{ "row": 5, "error": "Email không hợp lệ; Thiếu tổ chức mời (...)", "errors": ["Email không hợp lệ", "Thiếu tổ chức mời (...)"] }] }`
  - Kiểm tra **mọi dòng** trước, mỗi dòng báo **đủ lỗi** (`errors`), `error` = các lỗi nối bằng "; ".
  - `valid` = số dòng hợp lệ (dry_run: sẽ được tạo; import: đã tạo). `without_email` = số dòng hợp lệ không có email (sẽ không nhận thư mời).
  - Dòng hợp lệ được tạo, dòng lỗi bị bỏ qua (giống trước). SĐT bị Excel mất số 0 đầu (9 chữ số) được tự thêm số 0.
  - Lỗi có thể gặp: thiếu/không hợp lệ trường, tổ chức không tồn tại, email đã có trong hệ thống, email trùng dòng khác, vượt giới hạn khách mời / hạn mức tổ chức.

### Tổ chức mời
- `GET /organizations` → `{ "items": [{ "id", "name", "quota": null|number, "invited_count", "checked_in_count" }] }`
- `POST /organizations` `{ name, quota? }` · `PATCH /organizations/:id` · `DELETE /organizations/:id` (lỗi nếu còn khách)

### Thống kê
- `GET /stats` →
```json
{
  "limits": { "max_public": 150, "max_invited": 50, "max_public_total": 200 },
  "public":  { "total": 0, "pending": 0, "approved": 0, "rejected": 0, "waitlist": 0, "checked_in": 0 },
  "invited": { "total": 0, "checked_in": 0,
               "by_org": [{ "id": 1, "name": "Tổ chức A", "quota": null, "total": 0, "checked_in": 0 }] },
  "walkin":  { "total": 0, "checked_in": 0 },
  "expected_total": 0,          // public approved + invited
  "checked_in_total": 0,
  "channels":  [{ "label": "Facebook", "count": 0 }],
  "interests": [{ "label": "...", "count": 0 }],
  "checkins_by_slot": [{ "slot": "07:30", "count": 0 }],      // khung 15 phút, giờ VN
  "registrations_by_day": [{ "date": "2026-12-03", "count": 0 }],
  "emails": { "queued": 0, "sent": 0, "failed": 0 }
}
```

### Xuất Excel
- `GET /export.xlsx?<cùng bộ lọc với /guests>` → tải file `.xlsx`

### Nhắc lịch
- `POST /reminders/send` → `{ "queued": 180 }` (gửi Email #5 cho mọi khách approved chưa được nhắc)

### Cấu hình
- `GET /settings` → `{ "max_public": 150, "max_invited": 50, "max_public_total": 200, "registration_deadline": "ISO", "registration_open": true, "walkin_open": false, "docs_url": "", "hotline": "", "send_reject_email": true }`
- `PUT /settings` body: một phần các khoá trên → settings mới

### Tài khoản nhân viên
- `GET /users` → `{ "items": [{ "id", "username", "display_name", "role", "created_at" }] }`
- `POST /users` `{ username, password, display_name, role }` · `PATCH /users/:id` `{ password?, display_name?, role? }` · `DELETE /users/:id`

### Tài liệu hội thảo (đính kèm Email #6) — mới 03/12
- `GET /documents` → `{ "items": [{ "name", "size", "updated_at" }], "total_size": 4466646, "max_total_size": 14680064, "within_limit": true, "allowed_ext": [".pdf", ".pptx", ...] }`
  `within_limit=false` → email chỉ gửi link tải (hiển thị cảnh báo cho admin).
- `POST /documents` multipart field `file` (tối đa 200 MB; trùng tên thì ghi đè) → `201 { "name", ...như GET }`
- `DELETE /documents/:name` (encodeURIComponent tên file) → như GET

### Nhật ký email
- `GET /emails?status=queued|sent|failed&page=` → `{ "items": [EmailLog], "total": n, "page": 1, "page_size": 50 }`
  EmailLog: `{ "id", "guest_id", "guest_name", "template", "to_email", "status", "attempts", "last_error", "created_at", "sent_at" }`
- `POST /emails/:id/retry` → `{ "ok": true }`

## API Check-in (role `checkin` hoặc `admin`) — tiền tố `/api/checkin`
- `POST /scan` body `{ "token": "<nội dung QR>" }` (gửi nguyên chuỗi đọc được, server tự tách tiền tố `VSHT:`)
  → `{ "result": "ok" | "already" | "not_approved" | "not_found", "guest": Guest|null }`
  - `ok`: check-in thành công (đã xếp hàng Email #6)
  - `already`: đã check-in trước đó (`guest.checked_in_at`) — hiển thị cảnh báo, không gửi lại email
  - `not_approved`: khách chưa được duyệt / bị từ chối — hiển thị trạng thái, gợi ý "Check-in như khách tại chỗ"
- `GET /search?q=<>=2 ký tự>` → `{ "items": [Guest] }` (tối đa 20, mọi trạng thái)
- `POST /guests/:id` body `{ "force": false }` → `{ "result": "ok"|"already"|"not_approved", "guest": Guest }`
  `force: true` với khách chưa duyệt → chuyển thành khách tại chỗ (type `walkin`, `approved`) rồi check-in
- `POST /walkin` body `{ salutation, full_name, organization, position, phone, email, consent: true, channels?, channel_other?, interests?, interest_other? }` — `consent` bắt buộc (lưu `consent_at`)
  → `{ "result": "ok", "guest": Guest }`; nếu email đã tồn tại → `409 { "code": "EMAIL_EXISTS", "guest": Guest }` để giao diện chuyển sang check-in khách đó
- `GET /summary` → `{ "checked_in_total": 0, "expected_total": 0, "walkin_total": 0 }` (hiển thị đầu màn hình quét, làm mới mỗi 15s)

## Trang public (Claude làm, server-render)
- `/` — form đăng ký (nhúng iframe được từ viralsport.vn)
- `/tai-cho` — form đăng ký tại chỗ (chỉ mở khi `walkin_open = true`)
- `/qr/:token` — trang hiển thị lại mã QR của khách
- `/tai-lieu/:token` — trang tải tài liệu (chỉ khách đã check-in); `/tai-lieu/:token/:name` tải file
- `/login` — đăng nhập
