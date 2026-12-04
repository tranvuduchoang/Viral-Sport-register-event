'use strict';

const express = require('express');
const guests = require('../lib/guests');
const { requireRole } = require('../lib/auth');
const { AppError } = guests;

const router = express.Router();
router.use(requireRole('checkin', 'admin'));

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.post('/scan', wrap(async (req, res) => {
  res.json(await guests.scan(req.body && req.body.token, req.user.id));
}));

router.get('/search', wrap(async (req, res) => {
  res.json({ items: await guests.search(req.query.q) });
}));

router.post('/guests/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'BAD_ID', 'Mã không hợp lệ');
  const force = req.body ? req.body.force : undefined;
  if (force !== undefined && force !== true && force !== false) {
    throw new AppError(400, 'BAD_FORCE', 'Giá trị force phải là true hoặc false');
  }
  res.json(await guests.checkIn(id, req.user.id, 'manual', force === true));
}));

router.post('/walkin', wrap(async (req, res) => {
  try {
    res.status(201).json({ result: 'ok', guest: await guests.createWalkin(req.body || {}, req.user.id) });
  } catch (err) {
    if (err.code === 'EMAIL_EXISTS') {
      // Hai nhân viên nhập cùng khách đồng thời: bên thua ràng buộc unique vẫn nhận được hồ sơ để check-in
      const guest = err.guest || (await guests.findGuestByEmail(req.body && req.body.email));
      return res.status(409).json({ error: err.message, code: err.code, guest });
    }
    throw err;
  }
}));

router.get('/summary', wrap(async (req, res) => res.json(await guests.summary())));

module.exports = router;
