'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const auth = require('../lib/auth');

const router = express.Router();

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

function safeNext(n) {
  const s = String(n || '');
  return s.startsWith('/') && !s.startsWith('//') && !s.startsWith('/\\') ? s : '';
}

router.get('/login', async (req, res) => {
  const user = await auth.loadUser(req);
  const next = safeNext(req.query.next);
  if (user) return res.redirect(next || (user.role === 'admin' ? '/admin' : '/checkin'));
  res.render('login', { error: null, username: '', next });
});

router.post('/login', loginLimiter, async (req, res, nextFn) => {
  try {
    const next = safeNext(req.body.next);
    const user = await auth.login(req.body.username, req.body.password);
    if (!user) {
      return res.status(401).render('login', { error: 'Sai tên đăng nhập hoặc mật khẩu', username: req.body.username || '', next });
    }
    req.session.uid = user.id;
    req.session.ver = await auth.sessionVersion(user.id);
    res.redirect(next || (user.role === 'admin' ? '/admin' : '/checkin'));
  } catch (err) {
    nextFn(err);
  }
});

router.post('/logout', (req, res) => {
  req.session = null;
  res.redirect('/login');
});

router.get('/api/me', auth.requireRole('admin', 'checkin'), (req, res) => {
  res.json(req.user);
});

module.exports = router;
