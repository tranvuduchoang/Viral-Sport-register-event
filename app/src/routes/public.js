'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const guests = require('../lib/guests');
const { qrPng, qrDataUrl } = require('../lib/qr');
const { getSettings } = require('../settings');
const db = require('../db');
const { SALUTATIONS, CHANNELS, INTERESTS, EVENT, TYPE_LABELS } = require('../constants');

const router = express.Router();

// Chống spam theo IP. Lưu ý: nhiều khách dùng chung Wi-Fi (cùng IP công khai) — ở trường học và tại hội trường,
// nên giới hạn đủ rộng; form tại chỗ có giới hạn riêng cao hơn.
const limiter = (limit) => rateLimit({
  windowMs: 10 * 60 * 1000, limit, standardHeaders: true, legacyHeaders: false,
  handler: (req, res) => res.status(429).render('message', {
    title: 'Thao tác quá nhanh', tone: 'warn',
    message: 'Hệ thống nhận quá nhiều lượt gửi trong thời gian ngắn. Vui lòng thử lại sau ít phút.',
  }),
});
const registerLimiter = limiter(Number(process.env.RATE_LIMIT_REGISTER || 60));
const walkinLimiter = limiter(Number(process.env.RATE_LIMIT_WALKIN || 300));

const OPTIONS = { salutations: SALUTATIONS, channels: CHANNELS, interests: INTERESTS };

router.get('/api/options', (req, res) => res.json(OPTIONS));

function renderForm(res, { mode, values = {}, errors = {}, error = null, status = 200 }) {
  res.status(status).render('register', { mode, values, errors, error, options: OPTIONS, event: EVENT });
}

// ---------- Form đăng ký online ----------
router.get('/', async (req, res, next) => {
  try {
    const st = await guests.registrationState();
    if (!st.open) return res.render('message', { title: 'Cổng đăng ký đã đóng', tone: 'info', message: st.reason + ' Xin trân trọng cảm ơn Quý vị đã quan tâm.', event: EVENT });
    renderForm(res, { mode: 'public', values: { channels: [], interests: [] } });
  } catch (err) { next(err); }
});

router.post('/register', registerLimiter, async (req, res, next) => {
  // Honeypot chống bot: trường ẩn "website" phải để trống
  if (req.body.website) return res.render('register-done', { guest: { salutation: '', full_name: '', email: '' }, mode: 'public', event: EVENT });
  try {
    const g = await guests.registerPublic(req.body, req.ip);
    res.render('register-done', { guest: g, mode: 'public', event: EVENT });
  } catch (err) {
    if (err.status === 400) return renderForm(res, { mode: 'public', values: req.body, errors: err.fields || {}, error: 'Vui lòng kiểm tra lại các thông tin được đánh dấu.', status: 400 });
    if (err.status === 409 || err.status === 403) return renderForm(res, { mode: 'public', values: req.body, error: err.message, status: err.status });
    next(err);
  }
});

// ---------- Đăng ký tại chỗ (ngày sự kiện, khách tự điền trên điện thoại) ----------
router.get('/tai-cho', async (req, res, next) => {
  try {
    const s = await getSettings();
    if (!s.walkin_open) return res.render('message', { title: 'Chưa mở đăng ký tại chỗ', tone: 'info', message: 'Đăng ký tại chỗ chỉ mở vào ngày diễn ra hội thảo. Vui lòng liên hệ bàn đón tiếp.', event: EVENT });
    renderForm(res, { mode: 'walkin', values: { channels: [], interests: [] } });
  } catch (err) { next(err); }
});

router.post('/tai-cho', walkinLimiter, async (req, res, next) => {
  try {
    const s = await getSettings();
    if (!s.walkin_open) return res.redirect('/tai-cho');
    // Khách tự đăng ký: chưa check-in; hiện QR để nhân viên quét tại bàn đón tiếp
    const g = await guests.createWalkin(req.body, null);
    const { rows } = await db.query('SELECT qr_token FROM guests WHERE id = $1', [g.id]);
    res.set('Cache-Control', 'private, no-store');
    res.render('register-done', { guest: g, mode: 'walkin', event: EVENT, qrUrl: `/qr/${rows[0].qr_token}`, dataUrl: await qrDataUrl(rows[0].qr_token) });
  } catch (err) {
    if (err.status === 400) return renderForm(res, { mode: 'walkin', values: req.body, errors: err.fields || {}, error: 'Vui lòng kiểm tra lại các thông tin được đánh dấu.', status: 400 });
    if (err.code === 'EMAIL_EXISTS') {
      return renderForm(res, { mode: 'walkin', values: req.body, status: 409, error: 'Email này đã được đăng ký trước đó. Vui lòng đến bàn đón tiếp và cung cấp họ tên hoặc số điện thoại để được check-in.' });
    }
    next(err);
  }
});

// ---------- Xem lại mã QR (link trong email) ----------
async function guestByToken(token) {
  if (!/^[A-Za-z0-9_-]{10,64}$/.test(token)) return null;
  const { rows } = await db.query('SELECT * FROM guests WHERE qr_token = $1', [token]);
  return rows[0] || null;
}

router.get('/qr/:token.png', async (req, res, next) => {
  try {
    const g = await guestByToken(req.params.token);
    if (!g || g.status !== 'approved') return res.status(404).end();
    res.type('png').set('Cache-Control', 'private, max-age=3600').send(await qrPng(g.qr_token));
  } catch (err) { next(err); }
});

router.get('/qr/:token', async (req, res, next) => {
  try {
    const g = await guestByToken(req.params.token);
    if (!g) return res.status(404).render('message', { title: 'Không tìm thấy mã', tone: 'error', message: 'Đường dẫn không hợp lệ hoặc đã hết hiệu lực.', event: EVENT });
    if (g.status !== 'approved') {
      return res.render('message', { title: 'Mã QR chưa được kích hoạt', tone: 'info', message: 'Đăng ký của Quý vị chưa được xác nhận. Vui lòng chờ email xác nhận từ Ban Tổ chức.', event: EVENT });
    }
    res.set('Cache-Control', 'private, no-store');
    res.render('qr', { guest: g, typeLabel: TYPE_LABELS[g.type], dataUrl: await qrDataUrl(g.qr_token), event: EVENT });
  } catch (err) { next(err); }
});

// ---------- Tải tài liệu (link trong Email #6) — chỉ khách đã check-in ----------
const documents = require('../lib/documents');

async function docsGuard(req, res) {
  const g = await guestByToken(req.params.token);
  if (!g) { res.status(404).render('message', { title: 'Không tìm thấy', tone: 'error', message: 'Đường dẫn không hợp lệ.', event: EVENT }); return null; }
  if (!g.checked_in_at) {
    res.status(403).render('message', { title: 'Tài liệu chưa sẵn sàng', tone: 'info', message: 'Tài liệu hội thảo được gửi tới Quý vị sau khi check-in tại sự kiện.', event: EVENT });
    return null;
  }
  return g;
}

router.get('/tai-lieu/:token', async (req, res, next) => {
  try {
    const g = await docsGuard(req, res);
    if (!g) return;
    const { items } = await documents.list();
    res.set('Cache-Control', 'private, no-store');
    res.render('docs', { guest: g, items, event: EVENT });
  } catch (err) { next(err); }
});

router.get('/tai-lieu/:token/:name', async (req, res, next) => {
  try {
    const g = await docsGuard(req, res);
    if (!g) return;
    const p = await documents.filePath(req.params.name);
    if (!p) return res.status(404).render('message', { title: 'Không tìm thấy tài liệu', tone: 'error', message: 'Tài liệu không còn tồn tại.', event: EVENT });
    res.download(p, req.params.name);
  } catch (err) { next(err); }
});

module.exports = router;
