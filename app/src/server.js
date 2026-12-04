'use strict';

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieSession = require('cookie-session');
const config = require('./config');
const db = require('./db');
const mailer = require('./lib/mailer');
const { requireRole } = require('./lib/auth');
const { EVENT } = require('./constants');

const app = express();
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

app.set('trust proxy', 1); // chạy sau Cloudflare Tunnel / reverse proxy
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.disable('x-powered-by');

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'"],
      'img-src': ["'self'", 'data:', 'blob:'],
      'media-src': ["'self'", 'blob:'],
      'connect-src': ["'self'"],
      'frame-ancestors': ["'self'", ...config.frameAncestors],
      'form-action': ["'self'"],
      'upgrade-insecure-requests': null,
    },
  },
  // Cho phép nhúng form vào WordPress qua frame-ancestors (X-Frame-Options sẽ chặn nên tắt)
  xFrameOptions: false,
  crossOriginEmbedderPolicy: false,
  // 'no-referrer' (mặc định của helmet) khiến trình duyệt gửi "Origin: null" cho form POST → chặn nhầm ở bước chống CSRF.
  // 'same-origin': vẫn không lộ URL ra trang ngoài, nhưng gửi đúng Origin/Referer cho chính hệ thống.
  referrerPolicy: { policy: 'same-origin' },
}));

app.use(cookieSession({
  name: 'sid',
  keys: [config.sessionSecret],
  maxAge: 14 * 60 * 60 * 1000, // 14 giờ — đủ cho cả ngày sự kiện
  httpOnly: true,
  sameSite: 'lax',
  secure: config.baseUrl.startsWith('https://'),
}));

// Chống CSRF: mọi request ghi dữ liệu phải đến từ chính origin của hệ thống.
// (SameSite=Lax không đủ vì viralsport.vn và sukien.viralsport.vn là cùng "site".)
const SELF_ORIGIN = new URL(config.baseUrl).origin;
app.use((req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const source = req.get('origin') || (req.get('referer') ? (() => { try { return new URL(req.get('referer')).origin; } catch { return 'invalid'; } })() : null);
  if (!source) return next(); // client không phải trình duyệt (curl, test) — không mang cookie của nạn nhân
  const allowed = [SELF_ORIGIN, `${req.protocol}://${req.get('host')}`];
  if (allowed.includes(source)) return next();
  console.warn(`[csrf] chặn ${req.method} ${req.originalUrl} từ ${source}`);
  if (req.originalUrl.startsWith('/api/')) return res.status(403).json({ error: 'Yêu cầu không hợp lệ (sai nguồn gửi)', code: 'BAD_ORIGIN' });
  return res.status(403).render('message', { title: 'Yêu cầu không hợp lệ', tone: 'error', message: 'Vui lòng tải lại trang và thử lại.', event: EVENT });
});

app.use(express.urlencoded({ extended: true, limit: '100kb' }));
app.use(express.json({ limit: '200kb' }));

app.get('/healthz', (req, res) => res.json({ ok: true }));
app.get('/favicon.ico', (req, res) => res.redirect(301, '/img/logo-ush.png'));

// ---------- Trang giao diện admin / check-in (yêu cầu đăng nhập) ----------
const page = (file) => (req, res) => res.sendFile(path.join(PUBLIC_DIR, file));
const adminOnly = requireRole('admin');
const staff = requireRole('checkin', 'admin');
app.get('/admin', adminOnly, page('admin/index.html'));
app.get('/admin/guests', adminOnly, page('admin/guests.html'));
app.get('/admin/invited', adminOnly, page('admin/invited.html'));
app.get('/admin/settings', adminOnly, page('admin/settings.html'));
app.get('/checkin', staff, page('checkin/index.html'));
// Chặn truy cập trực tiếp file .html trong 2 thư mục này
app.get(/^\/admin\/.*\.html$/, adminOnly, (req, res, next) => next());
app.get(/^\/checkin\/.*\.html$/, staff, (req, res, next) => next());

// ---------- Tài nguyên tĩnh ----------
const QR_LIB = require.resolve('html5-qrcode/html5-qrcode.min.js');
app.get('/vendor/html5-qrcode.min.js', (req, res) => res.sendFile(QR_LIB, { maxAge: '7d' }));
app.use(express.static(PUBLIC_DIR, { index: false, maxAge: '1h' }));

// ---------- Route ----------
app.use(require('./routes/auth'));
app.use(require('./routes/public'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/checkin', require('./routes/checkin'));

app.use('/api', (req, res) => res.status(404).json({ error: 'Không tìm thấy API', code: 'NOT_FOUND' }));
app.use((req, res) => res.status(404).render('message', { title: 'Không tìm thấy trang', tone: 'error', message: 'Đường dẫn không tồn tại.', event: EVENT }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || (err.type === 'entity.parse.failed' ? 400 : 500);
  if (status >= 500) console.error('[error]', req.method, req.originalUrl, err);
  const message = status >= 500 ? 'Có lỗi hệ thống, vui lòng thử lại.' : err.message;
  if (req.originalUrl.startsWith('/api/')) {
    const body = { error: message, code: err.code || (status >= 500 ? 'SERVER_ERROR' : 'BAD_REQUEST') };
    if (err.fields) body.fields = err.fields;
    return res.status(status).json(body);
  }
  res.status(status).render('message', { title: 'Đã có lỗi xảy ra', tone: 'error', message, event: EVENT });
});

async function main() {
  config.assertProductionConfig();
  await db.waitForDb();
  await db.migrate();
  await mailer.start();
  const server = app.listen(config.port, () => {
    console.log(`[app] chạy tại ${config.baseUrl} (cổng ${config.port}); SMTP ${config.mail.host}:${config.mail.port}`);
  });
  const shutdown = () => {
    mailer.stop();
    server.close(() => db.pool.end().then(() => process.exit(0)));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[app] không khởi động được:', err);
    process.exit(1);
  });
}

module.exports = app;
