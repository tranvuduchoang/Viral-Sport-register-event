# MẪU EMAIL — Hội thảo 25/12/2026

> Trạng thái: **ĐÃ DUYỆT (03/12/2026) — dùng chính thức.** Mã nguồn: `app/src/lib/emails.js` (sửa nội dung phải cập nhật cả hai nơi).
> Người gửi: lấy từ `MAIL_FROM`. Giai đoạn hiện tại tạm dùng `Ban Tổ chức Hội thảo <tranvuduchoanghoang@gmail.com>` theo yêu cầu khách hàng 04/12/2026; địa chỉ chân thư lấy từ `CONTACT_EMAIL`.
> Biến thay thế: `{{danh_xung}}` (Ông/Bà), `{{ho_ten}}`, `{{don_vi}}`, `{{chuc_vu}}`, `{{ma_dang_ky}}` (vd HT-0001),
> `{{to_chuc_moi}}`, `{{gio_checkin}}`, `{{link_tai_lieu}}`, `{{hotline}}`, `{{email_lien_he}}` (từ `CONTACT_EMAIL`).
> Khối **CHÂN THƯ** và **THÔNG TIN HỘI THẢO** dùng chung, định nghĩa ở cuối file.

---

## #1 — Xác nhận đã nhận đăng ký (chờ duyệt)
**Tiêu đề:** [Hội thảo 25/12] Ban Tổ chức đã nhận thông tin đăng ký của {{danh_xung}} {{ho_ten}}

Kính gửi {{danh_xung}} **{{ho_ten}}**,

Ban Tổ chức Hội thảo khoa học **"Mô hình khởi nghiệp đổi mới sáng tạo cho sinh viên tại các cơ sở đào tạo lĩnh vực thể dục, thể thao thuộc Bộ Văn hóa, Thể thao và Du lịch"** trân trọng cảm ơn {{danh_xung}} đã quan tâm và đăng ký tham dự.

Thông tin đăng ký của {{danh_xung}} (mã **{{ma_dang_ky}}**) đã được ghi nhận và đang trong quá trình xét duyệt. Ban Tổ chức sẽ gửi thư xác nhận kèm **mã QR check-in** đến địa chỉ email này ngay khi hoàn tất.

Do số lượng chỗ ngồi có hạn, việc xét duyệt được thực hiện theo thứ tự đăng ký và mức độ phù hợp với nội dung hội thảo. Rất mong {{danh_xung}} thông cảm.

{{THÔNG TIN HỘI THẢO}}

{{CHÂN THƯ}}

---

## #2 — Xác nhận tham dự kèm QR check-in
**Tiêu đề:** [Hội thảo 25/12] Xác nhận tham dự & mã QR check-in — {{danh_xung}} {{ho_ten}}

Kính gửi {{danh_xung}} **{{ho_ten}}**,
{{chuc_vu}} — {{don_vi}}

Ban Tổ chức trân trọng thông báo đăng ký tham dự Hội thảo khoa học của {{danh_xung}} **đã được xác nhận**.

**Mã đăng ký:** {{ma_dang_ky}}

[ẢNH MÃ QR]

Khi đến hội thảo, kính mong {{danh_xung}} vui lòng **xuất trình mã QR trên** (trên điện thoại hoặc bản in) tại bàn đón tiếp để check-in. Sau khi check-in thành công, tài liệu hội thảo sẽ được gửi tới email của {{danh_xung}}.

Trường hợp không xuất trình được mã QR, {{danh_xung}} chỉ cần cung cấp họ tên hoặc số điện thoại đã đăng ký, Ban Tổ chức sẽ hỗ trợ check-in.

{{THÔNG TIN HỘI THẢO}}

Sự hiện diện của {{danh_xung}} là niềm vinh dự và góp phần quan trọng vào thành công của Hội thảo.

{{CHÂN THƯ}}

---

## #3 — Thông báo chưa thể sắp xếp chỗ (từ chối lịch sự)
**Tiêu đề:** [Hội thảo 25/12] Thông báo về đăng ký tham dự của {{danh_xung}} {{ho_ten}}

Kính gửi {{danh_xung}} **{{ho_ten}}**,

Ban Tổ chức Hội thảo khoa học trân trọng cảm ơn {{danh_xung}} đã quan tâm và đăng ký tham dự (mã **{{ma_dang_ky}}**).

Do số lượng chỗ ngồi tại hội trường có hạn và số lượng đăng ký đã vượt quá khả năng đón tiếp, Ban Tổ chức rất lấy làm tiếc **chưa thể sắp xếp chỗ tham dự** cho {{danh_xung}} trong lần này. Thông tin của {{danh_xung}} sẽ được lưu lại; trong trường hợp có chỗ trống, Ban Tổ chức sẽ chủ động liên hệ.

Ban Tổ chức rất mong tiếp tục nhận được sự quan tâm, đồng hành của {{danh_xung}} trong các hoạt động tiếp theo.

{{CHÂN THƯ}}

---

## #4 — Thư mời khách mời của Ban Tổ chức (kèm QR)
**Tiêu đề:** [Thư mời] Hội thảo khoa học ngày 25/12/2026 — Kính mời {{danh_xung}} {{ho_ten}}

Kính gửi {{danh_xung}} **{{ho_ten}}**,
{{chuc_vu}} — {{don_vi}}

Thực hiện kế hoạch triển khai nhiệm vụ khoa học và công nghệ cấp Bộ năm 2026–2027 (Mã số: 14.2026/HĐKHCN-TDTT), Khoa Quản lý Thể dục Thể thao – Trường Đại học Thể dục Thể thao TP.HCM phối hợp cùng {{to_chuc_moi}} **trân trọng kính mời {{danh_xung}}** đến tham dự Hội thảo khoa học:

**"MÔ HÌNH KHỞI NGHIỆP ĐỔI MỚI SÁNG TẠO CHO SINH VIÊN TẠI CÁC CƠ SỞ ĐÀO TẠO LĨNH VỰC THỂ DỤC, THỂ THAO THUỘC BỘ VĂN HÓA, THỂ THAO VÀ DU LỊCH"**

{{THÔNG TIN HỘI THẢO}}

**Mã khách mời:** {{ma_dang_ky}}

[ẢNH MÃ QR]

Kính mong {{danh_xung}} xuất trình mã QR trên tại bàn đón tiếp để Ban Tổ chức được đón tiếp chu đáo. Sự hiện diện và những ý kiến đóng góp quý báu của {{danh_xung}} sẽ góp phần quan trọng vào thành công của Hội thảo.

Rất hân hạnh được đón tiếp {{danh_xung}}!

{{CHÂN THƯ}}

---

## #5 — Nhắc lịch (gửi ngày 24/12)
**Tiêu đề:** [Nhắc lịch] Hội thảo khoa học diễn ra vào sáng mai 25/12/2026

Kính gửi {{danh_xung}} **{{ho_ten}}**,

Ban Tổ chức trân trọng nhắc {{danh_xung}} về Hội thảo khoa học sẽ diễn ra vào **sáng mai, thứ Sáu ngày 25/12/2026, từ 07:30 đến 11:30**.

- **Đón khách & check-in:** 07:00 – 07:25
- **Phát biểu khai mạc:** 07:30
- **Bế mạc, chụp ảnh lưu niệm:** 11:15 – 11:30
- **Địa điểm:** Hội trường S2.01, SIHUB — 123 Trương Định, phường Xuân Hòa, TP.HCM

> Giờ lấy từ file **LỊCH LÀM VIỆC HỘI THẢO KHOA HỌC** (bản cập nhật 24/12/2026).


Mã QR check-in của {{danh_xung}} (mã **{{ma_dang_ky}}**):

[ẢNH MÃ QR]

Để công tác đón tiếp diễn ra thuận lợi, kính mong {{danh_xung}} đến sớm trước giờ khai mạc khoảng 15 phút.

**LỊCH LÀM VIỆC HỘI THẢO** — Chương trình chi tiết ngày 25/12/2026 — bản PDF được đính kèm theo email này

[ẢNH LỊCH LÀM VIỆC — hiển thị ngay trong thân email, bấm vào mở ảnh lớn]

[Xem ảnh kích thước lớn] · [Tải lịch làm việc (PDF)]

Rất hân hạnh được đón tiếp {{danh_xung}}!

{{CHÂN THƯ}}

---

## #6 — Cảm ơn & gửi tài liệu sau check-in
**Tiêu đề:** [Hội thảo 25/12] Chào mừng {{danh_xung}} — Tài liệu hội thảo

Kính gửi {{danh_xung}} **{{ho_ten}}**,

Ban Tổ chức trân trọng cảm ơn {{danh_xung}} đã có mặt tại Hội thảo khoa học (check-in lúc **{{gio_checkin}}**).

**Trường hợp A — tài liệu ≤ 14 MB (đính kèm):**
Ban Tổ chức trân trọng gửi kèm theo email này tài liệu hội thảo:
- 📎 Tai-lieu-Hoi-thao-25-12-2026.pdf

Trường hợp không mở được tệp đính kèm, {{danh_xung}} vui lòng tải tài liệu qua đường dẫn sau:
👉 **[Tải tài liệu hội thảo]({{link_tai_lieu}})**

**Trường hợp B — tài liệu vượt 14 MB (chỉ gửi link):**
Tài liệu hội thảo được gửi tới {{danh_xung}} qua đường dẫn sau:
👉 **[Tải tài liệu hội thảo]({{link_tai_lieu}})**

> `{{link_tai_lieu}}` = `docs_url` nếu admin cấu hình, ngược lại là `https://<domain>/tai-lieu/<mã QR khách>` (chỉ mở được sau check-in).

Kính chúc {{danh_xung}} có một buổi hội thảo bổ ích, nhiều kết nối và cơ hội hợp tác.

{{CHÂN THƯ}}

---

## Khối dùng chung

### THÔNG TIN HỘI THẢO
> 🕗 **Thời gian:** 07:30 – 12:00, thứ Sáu ngày 25/12/2026 (đón tiếp từ 07:30)
> 📍 **Địa điểm:** Hội trường S2.01, Trung tâm Khởi nghiệp sáng tạo TP.HCM (SIHUB), 123 Trương Định, phường Xuân Hòa, TP.HCM
> 🏛 **Đơn vị tổ chức:** Khoa Quản lý Thể dục Thể thao – Trường Đại học Thể dục Thể thao TP.HCM
> 🤝 **Đơn vị thực hiện:** Công ty TNHH Đầu tư và Phát triển Thể thao Việt Nam Viral Sport

### CHÂN THƯ
Trân trọng,

**BAN TỔ CHỨC HỘI THẢO**
Khoa Quản lý Thể dục Thể thao – Trường Đại học Thể dục Thể thao TP.HCM
Email: {{email_lien_he}} {{#hotline}}| Hotline: {{hotline}}{{/hotline}}

<small>Đây là email tự động từ hệ thống đăng ký hội thảo. Vui lòng không chia sẻ mã QR cho người khác.</small>
