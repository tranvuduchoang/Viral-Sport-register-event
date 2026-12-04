'use strict';

const env = process.env;

const config = {
  port: Number(env.PORT || 8080),
  baseUrl: (env.BASE_URL || 'http://localhost:8080').replace(/\/+$/, ''),
  databaseUrl: env.DATABASE_URL || 'postgres://event:event_local_pw@localhost:5432/event',
  sessionSecret: env.SESSION_SECRET || 'dev-only-secret-change-me',
  // APP_ENV=production: bắt buộc khoá phiên & mật khẩu mạnh (kiểm tra trong assertProductionConfig)
  isProduction: env.APP_ENV === 'production',
  frameAncestors: (env.FRAME_ANCESTORS || 'https://viralsport.vn https://www.viralsport.vn').split(/\s+/).filter(Boolean),
  bootstrapUsers: [
    { username: env.ADMIN_USERNAME || 'admin', password: env.ADMIN_PASSWORD || 'admin123', role: 'admin', display_name: 'Quản trị viên' },
    { username: env.CHECKIN_USERNAME || 'checkin', password: env.CHECKIN_PASSWORD || 'checkin123', role: 'checkin', display_name: 'Nhân viên check-in' },
  ],
  mail: {
    from: env.MAIL_FROM || 'Ban Tổ chức Hội thảo <act@viralsport.vn>',
    host: env.SMTP_HOST || 'mailpit',
    port: Number(env.SMTP_PORT || 1025),
    secure: String(env.SMTP_SECURE || 'false') === 'true',
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
  },
  // Giá trị mặc định của bảng settings (admin sửa được trong giao diện)
  defaultSettings: {
    max_public: 150,
    max_invited: 50,
    max_public_total: 200,
    registration_deadline: '2026-12-23T16:59:00.000Z', // 23:59 23/12/2026 giờ VN
    registration_open: true,
    walkin_open: false,
    docs_url: '',
    hotline: '',
    send_reject_email: true,
  },
  timezone: 'Asia/Ho_Chi_Minh',
  qrPrefix: 'VSHT:',
};

const DEMO_VALUES = ['dev-only-secret-change-me', 'change-me-to-a-long-random-string', 'admin123', 'checkin123'];

/** Chạy thật mà thiếu cấu hình an toàn → dừng khởi động (fail fast) thay vì âm thầm dùng giá trị demo. */
function assertProductionConfig() {
  if (!config.isProduction) {
    console.warn('[config] APP_ENV khác production → cho phép giá trị demo (chỉ dùng trên máy local).');
    return;
  }
  const problems = [];
  const s = env.SESSION_SECRET || '';
  if (s.length < 32 || DEMO_VALUES.includes(s)) problems.push('SESSION_SECRET phải là chuỗi ngẫu nhiên ≥ 32 ký tự');
  for (const k of ['ADMIN_PASSWORD', 'CHECKIN_PASSWORD']) {
    const v = env[k] || '';
    if (v.length < 10 || DEMO_VALUES.includes(v)) problems.push(`${k} phải được đặt, ≥ 10 ký tự, khác mật khẩu demo`);
  }
  if (!config.baseUrl.startsWith('https://')) problems.push('BASE_URL phải dùng https://');
  if (problems.length) {
    throw new Error(`Cấu hình production không an toàn:\n - ${problems.join('\n - ')}`);
  }
}

config.assertProductionConfig = assertProductionConfig;
module.exports = config;
