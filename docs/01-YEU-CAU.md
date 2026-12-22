# YÊU CẦU & QUYẾT ĐỊNH DỰ ÁN — Hệ thống đăng ký / check-in Hội thảo 25/12/2026

> Nguồn sự thật duy nhất (single source of truth) cho cả Claude và Codex.
> Mọi thay đổi yêu cầu phải cập nhật file này + ghi vào `docs/02-TIEN-DO.md` (mục Nhật ký).
> Chốt với khách hàng ngày **03/12/2026** (khách trả lời "đồng ý hết" với toàn bộ đề xuất mặc định).

## 1. Thông tin sự kiện (lấy từ HTKH.pptx)
- **Tên:** Hội thảo khoa học "Mô hình khởi nghiệp đổi mới sáng tạo cho sinh viên tại các cơ sở đào tạo lĩnh vực thể dục, thể thao thuộc Bộ Văn hóa, Thể thao và Du lịch"
- **Thời gian:** 7:30 – 12:00, thứ Sáu ngày 25/12/2026 (đón tiếp & check-in 07:30–08:00)
- **Địa điểm:** Hội trường S2.01, Trung tâm Khởi nghiệp sáng tạo TP.HCM (SIHUB), 123 Trương Định, phường Xuân Hòa, TP.HCM
- **Đơn vị tổ chức:** Khoa Quản lý Thể dục Thể thao – Trường Đại học Thể dục Thể thao TP.HCM
- **Đơn vị thực hiện:** Công ty TNHH Đầu tư và Phát triển Thể thao Việt Nam Viral Sport
- **Email gửi đi:** tạm dùng tranvuduchoanghoang@gmail.com theo yêu cầu khách hàng ngày 04/12/2026; khi có quyền truy cập hộp thư thì chuyển về act@viralsport.vn. Tên hiển thị "Ban Tổ chức Hội thảo".
- **Website hiện có:** viralsport.vn (WordPress)
- **5 nhóm chủ đề** (dùng cho trường "Nội dung quan tâm"):
  1. Cơ sở lý luận, kinh nghiệm quốc tế và xu thế khởi nghiệp thể thao, kinh tế thể thao số
  2. Thực trạng nhận thức, động lực, năng lực và mức độ sẵn sàng khởi nghiệp của sinh viên
  3. Mô hình khởi nghiệp, vườn ươm, Living Lab và hệ sinh thái Tứ giác
  4. Nhận diện ý tưởng và phân khúc khởi nghiệp thể thao tiềm năng
  5. Giải pháp về vốn mồi, tín chỉ đào tạo, sân bãi và thương mại hóa sản phẩm

## 2. Đối tượng khách
| Loại | Số lượng | Cách vào hệ thống | Duyệt |
|---|---|---|---|
| Khách đăng ký thường (`public`) | Tối đa **150 đã duyệt** | Tự điền form online | BTC duyệt thủ công |
| Khách mời BTC (`invited`) | Tối đa **50** | Admin nhập tay / import Excel, gắn tổ chức mời | Tự động duyệt |
| Khách đăng ký tại chỗ (`walkin`) | **Không tính vào 150** | Tự quét QR tại bàn đón tiếp (form `/tai-cho`), hoặc nhân viên nhập giúp | Tự động duyệt. Nhân viên nhập → check-in ngay; khách tự điền → hiện QR, nhân viên quét mới check-in |

## 3. Form đăng ký (trường dữ liệu)
| Trường | Bắt buộc | Kiểu |
|---|---|---|
| Danh xưng (Ông / Bà) | Có | chọn 1 |
| Họ và tên | Có | text |
| Đơn vị công tác | Có | text |
| Chức vụ | Có | text |
| Số điện thoại | Có | text, chuẩn hoá số VN |
| Email | Có | email, **duy nhất** (không trùng). Riêng **khách mời BTC**: đơn vị công tác, chức vụ, SĐT và email **được để trống** (khách hàng chốt 22/12/2026) — khách không nhận thư mời/QR, ngày sự kiện check-in thủ công theo tên |
| Biết đến hội thảo qua kênh nào | Có | chọn nhiều: Facebook / Website / Email mời / Nhà trường / Bạn bè – đồng nghiệp / Báo chí (bổ sung 14/12, để BTC bố trí chỗ riêng) / Khác (ô ghi rõ) |
| Nội dung quan tâm | Có | chọn nhiều: 5 nhóm chủ đề ở trên + Khác (ô ghi rõ) |
| Đồng ý xử lý dữ liệu cá nhân (NĐ 13/2023) | Có | checkbox |

## 4. Quy trình & trạng thái
Trạng thái: `pending` (chờ duyệt) → `approved` (đã duyệt) | `rejected` (từ chối) | `waitlist` (danh sách chờ) ; cờ `checked_in_at`.

1. Khách gửi form → lưu `pending` → **Email #1** "Đã nhận đăng ký, đang chờ duyệt".
2. BTC duyệt → `approved` → **Email #2** xác nhận kèm QR (QR đính kèm ảnh + nhúng trong email).
3. BTC từ chối → `rejected` → **Email #3** từ chối lịch sự (có thể tắt bằng cấu hình).
4. **Giới hạn 150 tính theo số đã duyệt.** Khi đủ 150, không cho duyệt thêm; đơn mới vẫn nhận làm danh sách chờ; tổng đơn public đạt **200** thì đóng form.
5. **Hạn chót đăng ký online:** 23:59 ngày 23/12/2026 (cấu hình được).
6. Khách mời BTC: admin nhập / import → `approved` → **Email #4** thư mời kèm QR.
7. **Email #5 nhắc lịch** gửi 24/12 cho tất cả khách `approved` (admin bấm gửi hoặc hẹn giờ).
8. Ngày sự kiện: quét QR → check-in → **Email #6** gửi link tài liệu.
9. Khách mất QR: nhân viên tìm theo họ tên / SĐT / email / đơn vị → bấm check-in thủ công. Không đối chiếu CCCD.
10. Khách đăng ký tại chỗ (**khách hàng chốt 03/12/2026**, theo review Codex #3):
    - Nhân viên nhập giúp ở tab "Đăng ký tại chỗ" → `walkin`, `approved`, **check-in ngay** → Email #6.
    - Khách **tự điền** form `/tai-cho` trên điện thoại → `walkin`, `approved`, **chưa check-in**; màn hình hiện mã QR → khách đưa nhân viên quét → check-in → Email #6. Lý do: chống người ở xa biết link tự check-in giả. Khách lỡ đóng trang → nhân viên tìm theo tên/SĐT.
11. Quét trùng: hiển thị cảnh báo "Đã check-in lúc hh:mm", không gửi lại email.

## 5. Tài liệu sau check-in (cập nhật 03/12/2026 theo khách hàng)
- Tài liệu = **HTKH.pptx** (Tài liệu giới thiệu hội thảo), **gửi dưới dạng PDF** (khách hàng chốt 03/12: PDF thay cho pptx) đính kèm trong Email #6, cùng một bộ cho mọi khách.
- File gốc 25,4 MB vượt giới hạn email (Gmail 25 MB / Outlook 20 MB, base64 +33%) → Claude nén ảnh bên trong (giữ nguyên .pptx, 15 slide, đã mở kiểm tra bằng PowerPoint) còn 4,3 MB, rồi xuất **PDF 3,9 MB** (15 trang, đã nhúng phông Open Sans): `data/tai-lieu/Tai-lieu-Hoi-thao-25-12-2026.pdf`. Bản pptx nén lưu tại `data/luu-tru/`. File gốc HTKH.pptx không bị sửa.
- Mọi file trong `data/tai-lieu/` đều được đính kèm; admin có thể tải lên / xoá tài liệu (API `/api/admin/documents`).
- **Tổng dung lượng ≤ 14 MB → đính kèm** + kèm link tải dự phòng. **Vượt 14 MB → không đính kèm, chỉ gửi link tải** (quyết định của khách hàng 03/12).
- Link tải `/tai-lieu/<mã QR của khách>`: chỉ khách **đã check-in** mới mở được. Nếu cấu hình `docs_url` (link ngoài, vd Google Drive) thì dùng link đó thay thế.
- Lý do chọn PDF: pptx không nhúng phông Open Sans (máy khách thiếu phông sẽ hiển thị sai), PDF giữ đúng phông và mở dễ trên điện thoại.

## 6. Quản trị
- 2 vai trò: **admin** (duyệt, quản lý, khách mời, gửi email, xuất Excel, cấu hình) và **checkin** (chỉ quét QR, tìm kiếm & check-in thủ công, đăng ký tại chỗ).
- Trang danh sách: lọc theo loại khách / trạng thái / tổ chức mời / đã check-in; tìm kiếm; duyệt/từ chối hàng loạt.
- Thống kê: tổng đăng ký, đã duyệt / 150, khách mời / 50 (theo từng tổ chức), walk-in, đã check-in (theo loại), tỉ lệ check-in, biểu đồ kênh biết đến & nội dung quan tâm, check-in theo khung giờ.
- Xuất Excel (.xlsx) đầy đủ cột, có bộ lọc.

## 7. Kỹ thuật (đã chốt)
- **Triển khai:** ứng dụng riêng chạy Docker. Giai đoạn hiện tại dùng `https://171.244.142.140:6005` (khách đổi sang IP:port ngày 04/12/2026); `sukien.humanpsylab.com` để sau. WordPress chỉ gắn link / nhúng iframe form khi được yêu cầu.
- **Stack:** Node.js 22 + Express + PostgreSQL 16, giao diện server-render (EJS) + JS thuần; `qrcode` sinh QR; `html5-qrcode` quét QR bằng trình duyệt điện thoại; `exceljs` xuất Excel; `nodemailer` gửi mail.
- **Demo local:** `docker compose` gồm app + postgres + **Mailpit** (xem email, không gửi thật). Điện thoại truy cập qua **Cloudflare Tunnel** (HTTPS bắt buộc để dùng camera).
- **QR chứa:** mã token ngẫu nhiên khó đoán (không chứa thông tin cá nhân).
- **Giao diện:** tiếng Việt, logo & màu theo slide (ĐH TDTT TP.HCM + Viral Sport), mobile-first.

## 8. Phân công Claude ↔ Codex
- **Claude (lead):** kiến trúc, DB, backend (đăng ký, duyệt, giới hạn, QR, email, API check-in, Excel), form public, Docker, tích hợp, tài liệu.
- **Codex:** giao diện trang admin (danh sách, thống kê, khách mời) + màn hình quét QR / check-in thủ công / walk-in trên điện thoại, dựa trên API do Claude định nghĩa trong `docs/04-API.md`; sau đó **review chéo** code của Claude.
- Claude gọi Codex qua CLI (`codex exec`) và báo kết quả cho khách hàng.

## 9. Việc còn mở (khách hàng chưa cung cấp — dùng placeholder)
- [ ] Tên **3 tổ chức mời** và hạn mức từng tổ chức (tạm: Tổ chức A/B/C, không chia hạn mức, tổng 50)
- [x] ~~Link tài liệu~~ → tài liệu là HTKH.pptx, gửi đính kèm (03/12)
- [ ] Dịch vụ email của act@viralsport.vn + thông tin SMTP / App Password — **khách bổ sung sau**
- [x] Hosting **chạy được Docker** (03/12) → triển khai bằng docker compose như bản demo
- [ ] Hạn bàn giao bản demo
- [ ] File logo gốc (tạm trích từ HTKH.pptx)
- [ ] Hotline hỗ trợ khách ngày sự kiện — **khách bổ sung sau** (email tự ẩn dòng hotline khi trống)
- [x] Nội dung 6 mẫu email: **khách đã duyệt, dùng luôn** (03/12)
