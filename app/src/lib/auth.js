'use strict';

const bcrypt = require('bcryptjs');
const db = require('../db');

async function login(username, password) {
  const { rows } = await db.query('SELECT * FROM users WHERE lower(username) = lower($1)', [String(username || '').trim()]);
  const u = rows[0];
  // luôn chạy bcrypt để tránh dò tài khoản qua thời gian phản hồi
  const ok = await bcrypt.compare(String(password || ''), u ? u.password_hash : '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva');
  return ok && u ? { id: u.id, username: u.username, display_name: u.display_name, role: u.role } : null;
}

async function loadUser(req) {
  if (!req.session || !req.session.uid) return null;
  if (req._user !== undefined) return req._user;
  const { rows } = await db.query('SELECT id, username, display_name, role, password_hash FROM users WHERE id = $1', [req.session.uid]);
  const u = rows[0];
  // phiên của tài khoản đã bị xoá hoặc đổi mật khẩu -> vô hiệu
  req._user = u && req.session.ver === u.password_hash.slice(-8)
    ? { id: u.id, username: u.username, display_name: u.display_name, role: u.role }
    : null;
  return req._user;
}

const isApi = (req) => req.originalUrl.startsWith('/api/');

/** Middleware: yêu cầu đăng nhập với một trong các vai trò */
function requireRole(...roles) {
  return async (req, res, next) => {
    try {
      const user = await loadUser(req);
      if (!user) {
        if (isApi(req)) return res.status(401).json({ error: 'Vui lòng đăng nhập', code: 'UNAUTHENTICATED' });
        return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
      }
      if (!roles.includes(user.role)) {
        if (isApi(req)) return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này', code: 'FORBIDDEN' });
        return res.redirect(user.role === 'checkin' ? '/checkin' : '/admin');
      }
      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}

async function sessionVersion(userId) {
  const { rows } = await db.query('SELECT password_hash FROM users WHERE id = $1', [userId]);
  return rows[0] ? rows[0].password_hash.slice(-8) : '';
}

module.exports = { login, loadUser, requireRole, sessionVersion };
