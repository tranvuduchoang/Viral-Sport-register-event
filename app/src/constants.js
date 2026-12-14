'use strict';

const SALUTATIONS = ['Ông', 'Bà'];

const CHANNELS = ['Facebook', 'Website', 'Email mời', 'Nhà trường', 'Bạn bè – đồng nghiệp', 'Báo chí', 'Khác'];

// 5 nhóm chủ đề trọng tâm (HTKH.pptx, slide 4)
const INTERESTS = [
  'Cơ sở lý luận, kinh nghiệm quốc tế và xu thế khởi nghiệp thể thao, kinh tế thể thao số',
  'Thực trạng nhận thức, động lực, năng lực và mức độ sẵn sàng khởi nghiệp của sinh viên',
  'Mô hình khởi nghiệp, vườn ươm, Living Lab và hệ sinh thái Tứ giác',
  'Nhận diện ý tưởng và phân khúc khởi nghiệp thể thao tiềm năng',
  'Giải pháp về vốn mồi, tín chỉ đào tạo, sân bãi và thương mại hóa sản phẩm',
  'Khác',
];

const TYPE_LABELS = { public: 'Đăng ký online', invited: 'Khách mời BTC', walkin: 'Tại chỗ' };
const STATUS_LABELS = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối', waitlist: 'Danh sách chờ' };
const CHECKIN_METHOD_LABELS = { qr: 'Quét QR', manual: 'Thủ công', walkin: 'Tại chỗ' };
const CODE_PREFIX = { public: 'HT', invited: 'KM', walkin: 'TC' };

const EVENT = {
  title: 'Mô hình khởi nghiệp đổi mới sáng tạo cho sinh viên tại các cơ sở đào tạo lĩnh vực thể dục, thể thao thuộc Bộ Văn hóa, Thể thao và Du lịch',
  shortTitle: 'Hội thảo khoa học 25/12/2026',
  time: '07:30 – 12:00, thứ Sáu ngày 25/12/2026',
  checkinTime: '07:30 – 08:00',
  venue: 'Hội trường S2.01, Trung tâm Khởi nghiệp sáng tạo TP.HCM (SIHUB)',
  address: '123 Trương Định, phường Xuân Hòa, TP.HCM',
  organizer: 'Khoa Quản lý Thể dục Thể thao – Trường Đại học Thể dục Thể thao TP.HCM',
  executor: 'Công ty TNHH Đầu tư và Phát triển Thể thao Việt Nam Viral Sport',
  missionCode: '14.2026/HĐKHCN-TDTT',
  contactEmail: process.env.CONTACT_EMAIL || 'act@viralsport.vn',
  date: '2026-12-25',
};

module.exports = {
  SALUTATIONS, CHANNELS, INTERESTS, TYPE_LABELS, STATUS_LABELS, CHECKIN_METHOD_LABELS, CODE_PREFIX, EVENT,
};
