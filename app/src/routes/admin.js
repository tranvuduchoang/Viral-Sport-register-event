'use strict';

const express = require('express');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const db = require('../db');
const guests = require('../lib/guests');
const mailer = require('../lib/mailer');
const excel = require('../lib/excel');
const { TEMPLATES } = require('../lib/emails');
const { getSettings, updateSettings } = require('../settings');
const { requireRole } = require('../lib/auth');
const { AppError } = guests;

const router = express.Router();
router.use(requireRole('admin'));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const intId = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new AppError(400, 'BAD_ID', 'Mã không hợp lệ');
  return n;
};
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');

// ---------- Khách ----------
router.get('/guests', wrap(async (req, res) => res.json(await guests.list(req.query))));

router.get('/guests/:id', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const guest = await guests.getGuest(id);
  if (!guest) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy khách');
  const { rows } = await db.query(
    `SELECT id, guest_id, template, to_email, status, attempts, last_error, created_at, sent_at
     FROM email_queue WHERE guest_id = $1 ORDER BY id DESC`, [id]
  );
  res.json({ guest, emails: rows });
}));

router.patch('/guests/:id', wrap(async (req, res) => {
  res.json({ guest: await guests.update(intId(req.params.id), req.body || {}) });
}));

router.delete('/guests/:id', wrap(async (req, res) => {
  await guests.remove(intId(req.params.id));
  res.json({ ok: true });
}));

router.post('/guests/approve', wrap(async (req, res) => {
  res.json({ results: await guests.approve(req.body.ids, req.user.id) });
}));

router.post('/guests/reject', wrap(async (req, res) => {
  res.json({ results: await guests.reject(req.body.ids, req.user.id, req.body.send_email !== false) });
}));

router.post('/guests/:id/resend', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const template = String(req.body.template || '');
  if (!TEMPLATES[template]) throw new AppError(400, 'BAD_TEMPLATE', 'Mẫu email không hợp lệ');
  const g = await guests.getGuest(id);
  if (!g) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy khách');
  if (TEMPLATES[template].qr && g.status !== 'approved') throw new AppError(409, 'NOT_APPROVED', 'Khách chưa được duyệt nên không thể gửi mã QR');
  await mailer.enqueue(db, id, template, g.email);
  res.json({ ok: true });
}));

router.post('/guests/:id/undo-checkin', wrap(async (req, res) => {
  res.json({ guest: await guests.undoCheckin(intId(req.params.id)) });
}));

// ---------- Khách mời BTC ----------
router.post('/invited', wrap(async (req, res) => {
  res.status(201).json({ guest: await guests.createInvited(req.body || {}, req.user.id, req.body.send_email !== false) });
}));

router.get('/invited/template.xlsx', wrap(async (req, res) => {
  const orgs = (await db.query('SELECT name FROM organizations ORDER BY name')).rows.map((r) => r.name);
  const buf = await excel.invitedTemplate(orgs);
  res.attachment('mau-nhap-khach-moi.xlsx').type('xlsx').send(Buffer.from(buf));
}));

router.post('/invited/import', upload.single('file'), wrap(async (req, res) => {
  if (!req.file) throw new AppError(400, 'NO_FILE', 'Vui lòng chọn file Excel (.xlsx)');
  const sendEmail = String(req.body.send_email ?? 'true') !== 'false';
  let rows;
  try {
    rows = await excel.parseInvited(req.file.buffer);
  } catch {
    throw new AppError(400, 'BAD_FILE', 'Không đọc được file. Vui lòng dùng file mẫu định dạng .xlsx');
  }
  const orgs = (await db.query('SELECT id, name FROM organizations')).rows;
  const byName = new Map(orgs.map((o) => [o.name.trim().toLowerCase(), o.id]));
  let created = 0;
  const skipped = [];
  for (const { row, data } of rows) {
    const orgId = byName.get(String(data.inviter_org || '').trim().toLowerCase());
    if (!orgId) { skipped.push({ row, error: `Tổ chức mời "${data.inviter_org || ''}" không tồn tại` }); continue; }
    try {
      await guests.createInvited({ ...data, inviter_org_id: orgId }, req.user.id, sendEmail);
      created++;
    } catch (err) {
      if (!err.status) throw err;
      skipped.push({ row, error: err.message });
    }
  }
  res.json({ created, skipped });
}));

// ---------- Tổ chức mời ----------
router.get('/organizations', wrap(async (req, res) => {
  const { rows } = await db.query(
    `SELECT o.id, o.name, o.quota, count(g.id)::int AS invited_count, count(g.checked_in_at)::int AS checked_in_count
     FROM organizations o LEFT JOIN guests g ON g.inviter_org_id = o.id AND g.type = 'invited'
     GROUP BY o.id ORDER BY o.name`
  );
  res.json({ items: rows });
}));

function orgInput(body, partial) {
  const out = {};
  if (!partial || 'name' in body) {
    out.name = String(body.name || '').trim().slice(0, 150);
    if (!out.name) throw new AppError(400, 'VALIDATION', 'Vui lòng nhập tên tổ chức');
  }
  if (!partial || 'quota' in body) {
    const q = body.quota === null || body.quota === '' || body.quota === undefined ? null : Number(body.quota);
    if (q !== null && !(Number.isInteger(q) && q >= 0)) throw new AppError(400, 'VALIDATION', 'Hạn mức không hợp lệ');
    out.quota = q;
  }
  return out;
}

const orgUnique = (err) => {
  if (err.code === '23505') throw new AppError(409, 'ORG_EXISTS', 'Tên tổ chức đã tồn tại');
  throw err;
};

router.post('/organizations', wrap(async (req, res) => {
  const o = orgInput(req.body || {}, false);
  const { rows } = await db.query('INSERT INTO organizations (name, quota) VALUES ($1, $2) RETURNING id, name, quota', [o.name, o.quota]).catch(orgUnique);
  res.status(201).json({ organization: rows[0] });
}));

router.patch('/organizations/:id', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const o = orgInput(req.body || {}, true);
  const keys = Object.keys(o);
  if (keys.length) {
    const r = await db.query(`UPDATE organizations SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1`, [id, ...keys.map((k) => o[k])]).catch(orgUnique);
    if (!r.rowCount) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy tổ chức');
  }
  const { rows } = await db.query('SELECT id, name, quota FROM organizations WHERE id = $1', [id]);
  res.json({ organization: rows[0] });
}));

router.delete('/organizations/:id', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const n = (await db.query('SELECT count(*)::int AS n FROM guests WHERE inviter_org_id = $1', [id])).rows[0].n;
  if (n > 0) throw new AppError(409, 'ORG_IN_USE', `Tổ chức đang có ${n} khách mời, không thể xoá`);
  await db.query('DELETE FROM organizations WHERE id = $1', [id]);
  res.json({ ok: true });
}));

// ---------- Thống kê / Excel / nhắc lịch ----------
router.get('/stats', wrap(async (req, res) => res.json(await guests.stats())));

router.get('/export.xlsx', wrap(async (req, res) => {
  const buf = await excel.exportGuests(await guests.listAll(req.query));
  res.attachment(`danh-sach-khach-${stamp()}.xlsx`).type('xlsx').send(Buffer.from(buf));
}));

router.post('/reminders/send', wrap(async (req, res) => res.json({ queued: await guests.queueReminders() })));

// ---------- Cấu hình ----------
router.get('/settings', wrap(async (req, res) => res.json(await getSettings())));
router.put('/settings', wrap(async (req, res) => res.json(await updateSettings(req.body || {}))));

// ---------- Tài khoản ----------
const USER_COLS = 'id, username, display_name, role, created_at';

router.get('/users', wrap(async (req, res) => {
  res.json({ items: (await db.query(`SELECT ${USER_COLS} FROM users ORDER BY role, username`)).rows });
}));

function checkRole(role) {
  if (!['admin', 'checkin'].includes(role)) throw new AppError(400, 'VALIDATION', 'Vai trò không hợp lệ');
}
function checkPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 6) throw new AppError(400, 'VALIDATION', 'Mật khẩu tối thiểu 6 ký tự');
}

router.post('/users', wrap(async (req, res) => {
  const { username, password, display_name = '', role } = req.body || {};
  const un = String(username || '').trim();
  if (!/^[A-Za-z0-9._-]{3,40}$/.test(un)) throw new AppError(400, 'VALIDATION', 'Tên đăng nhập 3–40 ký tự, chỉ gồm chữ không dấu, số, . _ -');
  checkPassword(password);
  checkRole(role);
  const { rows } = await db.query(
    `INSERT INTO users (username, password_hash, display_name, role) VALUES ($1, $2, $3, $4) RETURNING ${USER_COLS}`,
    [un, await bcrypt.hash(password, 10), String(display_name).trim().slice(0, 80), role]
  ).catch((err) => {
    if (err.code === '23505') throw new AppError(409, 'USER_EXISTS', 'Tên đăng nhập đã tồn tại');
    throw err;
  });
  res.status(201).json({ user: rows[0] });
}));

router.patch('/users/:id', wrap(async (req, res) => {
  const id = intId(req.params.id);
  const b = req.body || {};
  const sets = [];
  const vals = [id];
  if (b.password !== undefined && b.password !== '') { checkPassword(b.password); vals.push(await bcrypt.hash(b.password, 10)); sets.push(`password_hash = $${vals.length}`); }
  if (b.display_name !== undefined) { vals.push(String(b.display_name).trim().slice(0, 80)); sets.push(`display_name = $${vals.length}`); }
  if (b.role !== undefined) {
    checkRole(b.role);
    if (id === req.user.id && b.role !== 'admin') throw new AppError(400, 'SELF_DEMOTE', 'Không thể tự hạ quyền của chính mình');
    vals.push(b.role); sets.push(`role = $${vals.length}`);
  }
  if (sets.length) {
    const r = await db.query(`UPDATE users SET ${sets.join(', ')} WHERE id = $1`, vals);
    if (!r.rowCount) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy tài khoản');
  }
  // tự đổi mật khẩu của mình -> giữ phiên hiện tại
  if (id === req.user.id && b.password) req.session.ver = (await db.query('SELECT password_hash FROM users WHERE id = $1', [id])).rows[0].password_hash.slice(-8);
  res.json({ user: (await db.query(`SELECT ${USER_COLS} FROM users WHERE id = $1`, [id])).rows[0] });
}));

router.delete('/users/:id', wrap(async (req, res) => {
  const id = intId(req.params.id);
  if (id === req.user.id) throw new AppError(400, 'SELF_DELETE', 'Không thể xoá tài khoản đang đăng nhập');
  await db.query('DELETE FROM users WHERE id = $1', [id]);
  res.json({ ok: true });
}));

// ---------- Tài liệu hội thảo (đính kèm Email #6) ----------
const documents = require('../lib/documents');
const docUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: documents.MAX_UPLOAD_BYTES } });

router.get('/documents', wrap(async (req, res) => res.json(await documents.list())));

router.post('/documents', docUpload.single('file'), wrap(async (req, res) => {
  if (!req.file) throw new AppError(400, 'NO_FILE', 'Vui lòng chọn file tài liệu');
  const name = await documents.save(req.file.originalname, req.file.buffer);
  res.status(201).json({ name, ...(await documents.list()) });
}));

// Gửi bù Email #6 cho khách đã check-in nhưng chưa nhận được tài liệu (vd check-in khi chưa có file)
router.post('/documents/resend', wrap(async (req, res) => {
  const queued = await db.tx(async (client) => {
    const { rows } = await client.query(
      `SELECT g.id, g.email FROM guests g
       WHERE g.checked_in_at IS NOT NULL AND g.docs_sent_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM email_queue e WHERE e.guest_id = g.id AND e.template = 'docs' AND e.status IN ('queued','sending'))`
    );
    for (const r of rows) await mailer.enqueue(client, r.id, 'docs', r.email);
    return rows.length;
  });
  res.json({ queued });
}));

router.delete('/documents/:name', wrap(async (req, res) => {
  if (!(await documents.remove(req.params.name))) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy tài liệu');
  res.json(await documents.list());
}));

// ---------- Nhật ký email ----------
router.get('/emails', wrap(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const size = 50;
  const status = ['queued', 'sending', 'sent', 'failed', 'skipped'].includes(req.query.status) ? req.query.status : null;
  const where = status ? 'WHERE e.status = $1' : '';
  const params = status ? [status] : [];
  const total = (await db.query(`SELECT count(*)::int AS n FROM email_queue e ${where}`, params)).rows[0].n;
  const { rows } = await db.query(
    `SELECT e.id, e.guest_id, g.full_name AS guest_name, e.template, e.to_email, e.status, e.attempts, e.last_error, e.created_at, e.sent_at
     FROM email_queue e LEFT JOIN guests g ON g.id = e.guest_id ${where}
     ORDER BY e.id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`, params
  );
  res.json({ items: rows, total, page, page_size: size });
}));

router.post('/emails/:id/retry', wrap(async (req, res) => {
  const ok = await mailer.retry(intId(req.params.id));
  if (!ok) throw new AppError(409, 'NOT_FAILED', 'Chỉ gửi lại được email lỗi');
  res.json({ ok: true });
}));

module.exports = router;
