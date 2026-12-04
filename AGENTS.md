# Hướng dẫn cho AI agent (Codex & Claude)

Dự án: hệ thống đăng ký / duyệt / gửi QR / check-in cho Hội thảo khoa học ngày 25/12/2026.

## Đọc TRƯỚC khi làm bất cứ việc gì
1. `docs/01-YEU-CAU.md` — yêu cầu & quyết định đã chốt (nguồn sự thật duy nhất)
2. `docs/02-TIEN-DO.md` — checklist & nhật ký tiến độ
3. `docs/04-API.md` — hợp đồng API giữa backend (Claude) và giao diện (Codex)
4. `docs/03-MAU-EMAIL.md` — mẫu email

## Quy tắc
- Không tự ý đổi yêu cầu đã chốt. Nếu thấy cần đổi → ghi đề xuất vào mục "Đề xuất" cuối `docs/02-TIEN-DO.md`, không tự sửa.
- Chỉ sửa file thuộc phạm vi được giao (xem "Phân công" trong 01-YEU-CAU.md). Cần đổi API → ghi đề xuất, không sửa backend.
- Sau mỗi phần việc: tick checklist + thêm 1 dòng vào "Nhật ký" trong `docs/02-TIEN-DO.md` (ngày, agent, việc, kết quả).
- Giao diện & thông báo bằng tiếng Việt, mobile-first.
- Không commit / push git trừ khi được yêu cầu.
- Không đưa secret thật vào repo (dùng `.env`, đã gitignore).

## Chạy dự án
Xem `README.md` (docker compose up).
