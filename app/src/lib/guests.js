'use strict';

// Nghiệp vụ khách: đăng ký, duyệt, giới hạn số lượng, check-in.
// Mọi thao tác ảnh hưởng tới giới hạn đều chạy trong transaction + advisory lock để không vượt 150/50.
const db = require('../db');
const { getSettings } = require('../settings');
const { validateGuest } = require('./validate');
const { newToken, parseScanned } = require('./qr');
const mailer = require('./mailer');
const { CODE_PREFIX, CHANNELS, INTERESTS } = require('../constants');

const LIMIT_LOCK = 25122026;

class AppError extends Error {
  constructor(status, code, message, extra) {
    super(message);
    this.status = status;
    this.code = code;
    if (extra) Object.assign(this, extra);
  }
}

const GUEST_SELECT = `
  SELECT g.*, o.name AS inviter_org_name, u.username AS checked_in_by_username
  FROM guests g
  LEFT JOIN organizations o ON o.id = g.inviter_org_id
  LEFT JOIN users u ON u.id = g.checked_in_by`;

function serialize(r) {
  if (!r) return null;
  return {
    id: r.id,
    code: r.code,
    type: r.type,
    status: r.status,
    salutation: r.salutation,
    full_name: r.full_name,
    organization: r.organization,
    position: r.position,
    phone: r.phone,
    email: r.email,
    channels: r.channels || [],
    channel_other: r.channel_other,
    interests: r.interests || [],
    interest_other: r.interest_other,
    inviter_org: r.inviter_org_id ? { id: r.inviter_org_id, name: r.inviter_org_name } : null,
    note: r.note,
    consent_at: r.consent_at,
    created_at: r.created_at,
    approved_at: r.approved_at,
    rejected_at: r.rejected_at,
    checked_in_at: r.checked_in_at,
    checkin_method: r.checkin_method,
    checked_in_by: r.checked_in_by_username || null,
    reminder_sent_at: r.reminder_sent_at,
  };
}

async function getRow(client, id, lock = false) {
  if (lock) await client.query('SELECT 1 FROM guests WHERE id = $1 FOR UPDATE', [id]);
  const { rows } = await client.query(`${GUEST_SELECT} WHERE g.id = $1`, [id]);
  return rows[0];
}

async function getGuest(id) {
  return serialize(await getRow(db, id));
}

async function findByEmail(client, email) {
  if (!email) return undefined;
  const { rows } = await client.query(`${GUEST_SELECT} WHERE lower(g.email) = lower($1)`, [email]);
  return rows[0];
}

async function nextCode(client, type) {
  const { rows } = await client.query(`SELECT nextval('seq_code_${type}') AS n`);
  const n = Number(rows[0].n);
  return `${CODE_PREFIX[type]}-${String(n).padStart(type === 'public' ? 4 : 3, '0')}`;
}

function assertValid(errors) {
  if (Object.keys(errors).length) {
    throw new AppError(400, 'VALIDATION', Object.values(errors)[0], { fields: errors });
  }
}

async function lockLimits(client) {
  await client.query('SELECT pg_advisory_xact_lock($1)', [LIMIT_LOCK]);
}

async function countPublic(client) {
  const { rows } = await client.query(
    `SELECT count(*)::int AS total, count(*) FILTER (WHERE status = 'approved')::int AS approved
     FROM guests WHERE type = 'public'`
  );
  return rows[0];
}

async function insertGuest(client, type, status, data, extra = {}) {
  const code = await nextCode(client, type);
  try {
    const { rows } = await client.query(
      `INSERT INTO guests (code, type, status, salutation, full_name, organization, position, phone, email,
         channels, channel_other, interests, interest_other, consent_at, inviter_org_id, qr_token, note,
         approved_at, approved_by, checked_in_at, checked_in_by, checkin_method, created_ip)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
       RETURNING id`,
      [
        code, type, status, data.salutation, data.full_name, data.organization, data.position, data.phone, data.email,
        data.channels || [], data.channel_other || null, data.interests || [], data.interest_other || null,
        extra.consent ? new Date() : null, extra.inviter_org_id || null, newToken(), data.note || null,
        status === 'approved' ? new Date() : null, extra.approved_by || null,
        extra.checked_in ? new Date() : null, extra.checked_in ? extra.user_id || null : null,
        extra.checked_in ? 'walkin' : null, extra.ip || null,
      ]
    );
    return rows[0].id;
  } catch (err) {
    if (err.code === '23505' && /email/.test(err.constraint || err.detail || '')) {
      throw new AppError(409, 'EMAIL_EXISTS', 'Email này đã được đăng ký');
    }
    throw err;
  }
}

// ---------- Đăng ký online (khách tự điền) ----------
async function registrationState(client = db) {
  const s = await getSettings(client);
  const c = await countPublic(client);
  let open = s.registration_open;
  let reason = null;
  if (!s.registration_open) reason = 'Cổng đăng ký đã đóng.';
  else if (Date.now() > Date.parse(s.registration_deadline)) { open = false; reason = 'Đã hết hạn đăng ký trực tuyến.'; }
  else if (c.total >= s.max_public_total) { open = false; reason = 'Số lượng đăng ký đã đạt giới hạn.'; }
  return { open, reason, settings: s, counts: c, full: c.approved >= s.max_public };
}

async function registerPublic(input, ip) {
  const { data, errors } = validateGuest(input, { requireSurvey: true, requireConsent: true });
  assertValid(errors);
  const id = await db.tx(async (client) => {
    await lockLimits(client);
    const st = await registrationState(client);
    if (!st.open) throw new AppError(403, 'REGISTRATION_CLOSED', st.reason);
    if (await findByEmail(client, data.email)) {
      throw new AppError(409, 'EMAIL_EXISTS', 'Email này đã được đăng ký. Nếu cần hỗ trợ, vui lòng liên hệ Ban Tổ chức.');
    }
    const status = st.full ? 'waitlist' : 'pending';
    const gid = await insertGuest(client, 'public', status, data, { consent: true, ip });
    await mailer.enqueue(client, gid, 'received', data.email);
    return gid;
  });
  return getGuest(id);
}

// ---------- Khách mời BTC ----------
async function createInvited(input, userId, sendEmail = true) {
  const { data, errors } = validateGuest(input, { invitedOptional: true });
  const orgId = Number(input.inviter_org_id);
  if (!Number.isInteger(orgId) || orgId <= 0) errors.inviter_org_id = 'Vui lòng chọn tổ chức mời';
  assertValid(errors);
  const id = await db.tx(async (client) => {
    await lockLimits(client);
    const s = await getSettings(client);
    const org = (await client.query('SELECT * FROM organizations WHERE id = $1', [orgId])).rows[0];
    if (!org) throw new AppError(400, 'ORG_NOT_FOUND', 'Tổ chức mời không tồn tại');
    const { rows } = await client.query(
      `SELECT count(*)::int AS total, count(*) FILTER (WHERE inviter_org_id = $1)::int AS org_total
       FROM guests WHERE type = 'invited'`, [orgId]
    );
    if (rows[0].total >= s.max_invited) throw new AppError(409, 'INVITED_FULL', `Đã đủ ${s.max_invited} khách mời`);
    if (org.quota !== null && rows[0].org_total >= org.quota) {
      throw new AppError(409, 'ORG_QUOTA_FULL', `${org.name} đã dùng hết hạn mức ${org.quota} khách mời`);
    }
    if (await findByEmail(client, data.email)) throw new AppError(409, 'EMAIL_EXISTS', 'Email này đã có trong danh sách');
    const gid = await insertGuest(client, 'invited', 'approved', data, { inviter_org_id: orgId, approved_by: userId });
    if (sendEmail && data.email) await mailer.enqueue(client, gid, 'invite', data.email);
    return gid;
  });
  return getGuest(id);
}

// ---------- Khách tại chỗ ----------
/**
 * userId có giá trị (nhân viên nhập ở quầy) → check-in ngay + gửi tài liệu.
 * userId = null (khách tự điền ở /tai-cho) → chỉ tạo hồ sơ + hiện QR trên màn hình;
 *   khách đưa QR cho nhân viên quét mới được check-in (chống người ở xa tự check-in giả — review Codex #3).
 */
async function createWalkin(input, userId) {
  const { data, errors } = validateGuest(input, { requireSurvey: false, requireConsent: true });
  assertValid(errors);
  const byStaff = !!userId;
  const id = await db.tx(async (client) => {
    const existing = await findByEmail(client, data.email);
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'Email này đã có trong hệ thống', { guest: serialize(existing) });
    }
    const gid = await insertGuest(client, 'walkin', 'approved', data, {
      consent: true, checked_in: byStaff, user_id: userId, approved_by: userId,
    });
    if (byStaff) await mailer.enqueue(client, gid, 'docs', data.email);
    return gid;
  });
  return getGuest(id);
}

async function findGuestByEmail(email) {
  if (!email) return null;
  return serialize(await findByEmail(db, String(email).trim()));
}
// ---------- Duyệt / từ chối ----------
async function approveOne(id, userId) {
  return db.tx(async (client) => {
    await lockLimits(client);
    const g = await getRow(client, id, true);
    if (!g) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy khách');
    if (g.type !== 'public') throw new AppError(400, 'NOT_PUBLIC', 'Chỉ duyệt được khách đăng ký online');
    if (g.status === 'approved') throw new AppError(409, 'ALREADY', 'Khách đã được duyệt trước đó');
    const s = await getSettings(client);
    const c = await countPublic(client);
    if (c.approved >= s.max_public) throw new AppError(409, 'PUBLIC_FULL', `Đã đủ ${s.max_public} khách đăng ký`);
    await client.query(
      `UPDATE guests SET status = 'approved', approved_at = now(), approved_by = $2, rejected_at = NULL, updated_at = now() WHERE id = $1`,
      [id, userId]
    );
    await mailer.enqueue(client, id, 'confirm', g.email);
  });
}

async function rejectOne(id, userId, sendEmail) {
  const s = await getSettings();
  return db.tx(async (client) => {
    const g = await getRow(client, id, true);
    if (!g) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy khách');
    if (g.type !== 'public') throw new AppError(400, 'NOT_PUBLIC', 'Chỉ từ chối được khách đăng ký online');
    if (g.status === 'rejected') throw new AppError(409, 'ALREADY', 'Khách đã bị từ chối trước đó');
    if (g.checked_in_at) throw new AppError(409, 'CHECKED_IN', 'Khách đã check-in, không thể từ chối');
    await client.query(
      `UPDATE guests SET status = 'rejected', rejected_at = now(), approved_at = NULL, approved_by = NULL, updated_at = now() WHERE id = $1`,
      [id]
    );
    if (sendEmail && s.send_reject_email) await mailer.enqueue(client, id, 'reject', g.email);
  });
}

async function bulk(ids, fn) {
  const results = [];
  for (const id of [...new Set((ids || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))]) {
    try {
      await fn(id);
      results.push({ id, ok: true });
    } catch (err) {
      if (!err.status) throw err;
      results.push({ id, ok: false, error: err.message });
    }
  }
  return results;
}

const approve = (ids, userId) => bulk(ids, (id) => approveOne(id, userId));
const reject = (ids, userId, sendEmail = true) => bulk(ids, (id) => rejectOne(id, userId, sendEmail));

// ---------- Check-in ----------
/** Trả về { result: ok|already|not_approved, guest } */
async function checkIn(id, userId, method, force = false) {
  const outcome = await db.tx(async (client) => {
    const g = await getRow(client, id, true);
    if (!g) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy khách');
    if (g.checked_in_at) return 'already';
    if (g.status !== 'approved') {
      if (!force) return 'not_approved';
      // Khách chưa duyệt/bị từ chối nhưng có mặt -> chuyển thành khách tại chỗ (không tính vào 150)
      await client.query(
        `UPDATE guests SET type = 'walkin', status = 'approved', approved_at = now(), approved_by = $2, rejected_at = NULL WHERE id = $1`,
        [id, userId]
      );
    }
    await client.query(
      `UPDATE guests SET checked_in_at = now(), checked_in_by = $2, checkin_method = $3, updated_at = now() WHERE id = $1`,
      [id, userId, force && g.status !== 'approved' ? 'walkin' : method]
    );
    await mailer.enqueue(client, id, 'docs', g.email);
    return 'ok';
  });
  return { result: outcome, guest: await getGuest(id) };
}

async function scan(raw, userId) {
  const token = parseScanned(raw);
  if (!token) return { result: 'not_found', guest: null };
  const { rows } = await db.query('SELECT id FROM guests WHERE qr_token = $1', [token]);
  if (!rows[0]) return { result: 'not_found', guest: null };
  return checkIn(rows[0].id, userId, 'qr', false);
}

async function undoCheckin(id) {
  const { rowCount } = await db.query(
    `UPDATE guests SET checked_in_at = NULL, checked_in_by = NULL, checkin_method = NULL, updated_at = now() WHERE id = $1`,
    [id]
  );
  if (!rowCount) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy khách');
  return getGuest(id);
}

async function search(q) {
  const term = String(q || '').trim();
  if (term.length < 2) return [];
  const digits = term.replace(/\D/g, '');
  const { rows } = await db.query(
    `${GUEST_SELECT}
     WHERE unaccent_vi(g.full_name) ILIKE unaccent_vi($1) OR g.email ILIKE $1
        OR unaccent_vi(g.organization) ILIKE unaccent_vi($1) OR g.code ILIKE $1
        OR (length($2) >= 3 AND g.phone LIKE '%' || $2 || '%')
     ORDER BY (g.status = 'approved') DESC, g.full_name
     LIMIT 20`,
    [`%${term}%`, digits]
  );
  return rows.map(serialize);
}

// ---------- Danh sách / lọc ----------
const SORTS = {
  created_at: 'g.created_at ASC', '-created_at': 'g.created_at DESC',
  full_name: 'g.full_name ASC', '-full_name': 'g.full_name DESC',
  checked_in_at: 'g.checked_in_at ASC NULLS LAST', '-checked_in_at': 'g.checked_in_at DESC NULLS LAST',
  code: 'g.code ASC', '-code': 'g.code DESC',
};

function buildWhere(f) {
  const where = [];
  const params = [];
  const p = (v) => { params.push(v); return `$${params.length}`; };
  if (['public', 'invited', 'walkin'].includes(f.type)) where.push(`g.type = ${p(f.type)}`);
  if (['pending', 'approved', 'rejected', 'waitlist'].includes(f.status)) where.push(`g.status = ${p(f.status)}`);
  if (f.org_id && Number(f.org_id) > 0) where.push(`g.inviter_org_id = ${p(Number(f.org_id))}`);
  if (f.checked_in === 'true') where.push('g.checked_in_at IS NOT NULL');
  if (f.checked_in === 'false') where.push('g.checked_in_at IS NULL');
  const q = String(f.q || '').trim();
  if (q) {
    const ph = p(`%${q}%`);
    const digits = q.replace(/\D/g, '');
    const phoneCond = digits.length >= 3 ? ` OR g.phone LIKE ${p(`%${digits}%`)}` : '';
    where.push(`(unaccent_vi(g.full_name) ILIKE unaccent_vi(${ph}) OR g.email ILIKE ${ph} OR unaccent_vi(g.organization) ILIKE unaccent_vi(${ph}) OR g.code ILIKE ${ph}${phoneCond})`);
  }
  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

async function list(f = {}) {
  const page = Math.max(1, parseInt(f.page, 10) || 1);
  const pageSize = Math.min(500, Math.max(1, parseInt(f.page_size, 10) || 50));
  const { sql, params } = buildWhere(f);
  const order = SORTS[f.sort] || SORTS['-created_at'];
  const total = (await db.query(`SELECT count(*)::int AS n FROM guests g ${sql}`, params)).rows[0].n;
  const { rows } = await db.query(
    `${GUEST_SELECT} ${sql} ORDER BY ${order}, g.id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    params
  );
  return { items: rows.map(serialize), total, page, page_size: pageSize };
}

async function listAll(f = {}) {
  const { sql, params } = buildWhere(f);
  const order = SORTS[f.sort] || 'g.type, g.code';
  const { rows } = await db.query(`${GUEST_SELECT} ${sql} ORDER BY ${order}, g.id`, params);
  return rows.map(serialize);
}

// ---------- Sửa / xoá ----------
async function update(id, patch) {
  const cur = (await db.query('SELECT type FROM guests WHERE id = $1', [id])).rows[0];
  if (!cur) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy khách');
  const { data, errors } = validateGuest(patch, { partial: true, invitedOptional: cur.type === 'invited' });
  if (Object.prototype.hasOwnProperty.call(patch, 'inviter_org_id')) {
    const v = patch.inviter_org_id === null || patch.inviter_org_id === '' ? null : Number(patch.inviter_org_id);
    if (v !== null && !(Number.isInteger(v) && v > 0)) errors.inviter_org_id = 'Tổ chức mời không hợp lệ';
    else data.inviter_org_id = v;
  }
  assertValid(errors);
  const keys = Object.keys(data);
  if (!keys.length) return getGuest(id);
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
  try {
    const { rowCount } = await db.query(`UPDATE guests SET ${sets}, updated_at = now() WHERE id = $1`, [id, ...keys.map((k) => data[k])]);
    if (!rowCount) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy khách');
  } catch (err) {
    if (err.code === '23505') throw new AppError(409, 'EMAIL_EXISTS', 'Email này đã thuộc về khách khác');
    if (err.code === '23503') throw new AppError(400, 'ORG_NOT_FOUND', 'Tổ chức mời không tồn tại');
    throw err;
  }
  return getGuest(id);
}

async function remove(id) {
  const { rowCount } = await db.query('DELETE FROM guests WHERE id = $1', [id]);
  if (!rowCount) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy khách');
}

// ---------- Thống kê ----------
async function stats() {
  const s = await getSettings();
  const byType = (await db.query(
    `SELECT type, status, count(*)::int AS n, count(checked_in_at)::int AS checked FROM guests GROUP BY type, status`
  )).rows;
  const pub = { total: 0, pending: 0, approved: 0, rejected: 0, waitlist: 0, checked_in: 0 };
  const inv = { total: 0, checked_in: 0 };
  const walk = { total: 0, checked_in: 0 };
  for (const r of byType) {
    const tgt = r.type === 'public' ? pub : r.type === 'invited' ? inv : walk;
    tgt.total += r.n;
    tgt.checked_in += r.checked;
    if (r.type === 'public') pub[r.status] += r.n;
  }
  inv.by_org = (await db.query(
    `SELECT o.id, o.name, o.quota, count(g.id)::int AS total, count(g.checked_in_at)::int AS checked_in
     FROM organizations o LEFT JOIN guests g ON g.inviter_org_id = o.id AND g.type = 'invited'
     GROUP BY o.id ORDER BY o.name`
  )).rows;

  const countArr = async (col, labels) => {
    const { rows } = await db.query(`SELECT x AS label, count(*)::int AS count FROM guests, unnest(${col}) AS x GROUP BY x`);
    const m = Object.fromEntries(rows.map((r) => [r.label, r.count]));
    return labels.map((label) => ({ label, count: m[label] || 0 }));
  };

  const slots = (await db.query(
    `SELECT to_char(date_bin('15 minutes', checked_in_at AT TIME ZONE 'Asia/Ho_Chi_Minh', '2000-01-01'), 'HH24:MI') AS slot,
            count(*)::int AS count
     FROM guests WHERE checked_in_at IS NOT NULL GROUP BY 1 ORDER BY 1`
  )).rows;
  const days = (await db.query(
    `SELECT to_char((created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD') AS date, count(*)::int AS count
     FROM guests WHERE type = 'public' GROUP BY 1 ORDER BY 1`
  )).rows;
  const emails = { queued: 0, sent: 0, failed: 0 };
  for (const r of (await db.query(`SELECT status, count(*)::int AS n FROM email_queue GROUP BY status`)).rows) {
    if (r.status === 'sending') emails.queued += r.n; else emails[r.status] = r.n;
  }

  return {
    limits: { max_public: s.max_public, max_invited: s.max_invited, max_public_total: s.max_public_total },
    public: pub,
    invited: inv,
    walkin: walk,
    expected_total: pub.approved + inv.total,
    checked_in_total: pub.checked_in + inv.checked_in + walk.checked_in,
    channels: await countArr('channels', CHANNELS),
    interests: await countArr('interests', INTERESTS),
    checkins_by_slot: slots,
    registrations_by_day: days,
    emails,
  };
}

async function summary() {
  const { rows } = await db.query(
    `SELECT count(checked_in_at)::int AS checked_in_total,
            count(*) FILTER (WHERE status = 'approved' AND type IN ('public','invited'))::int AS expected_total,
            count(*) FILTER (WHERE type = 'walkin')::int AS walkin_total
     FROM guests`
  );
  return rows[0];
}

/** Xếp hàng email nhắc lịch cho mọi khách approved chưa được nhắc */
async function queueReminders() {
  return db.tx(async (client) => {
    const { rows } = await client.query(
      `UPDATE guests SET reminder_sent_at = now()
       WHERE status = 'approved' AND type IN ('public','invited') AND reminder_sent_at IS NULL AND checked_in_at IS NULL
         AND email IS NOT NULL
       RETURNING id, email`
    );
    for (const r of rows) await mailer.enqueue(client, r.id, 'reminder', r.email);
    return rows.length;
  });
}

// ---------- Import khách mời từ Excel ----------
const MAX_IMPORT_ROWS = 1000;

/**
 * rows: [{ row, data }] từ excel.parseInvited. Kiểm tra TẤT CẢ dòng trước (báo đủ lỗi mỗi dòng),
 * dryRun = true -> chỉ trả kết quả kiểm tra, không tạo khách / không gửi thư.
 * defaultOrgId: tổ chức mời dùng cho dòng để trống cột "Tổ chức mời".
 */
async function importInvited(rows, { defaultOrgId = null, dryRun = false, sendEmail = true, userId = null } = {}) {
  if (rows.length > MAX_IMPORT_ROWS) throw new AppError(400, 'TOO_MANY_ROWS', `File có ${rows.length} dòng, tối đa ${MAX_IMPORT_ROWS} dòng mỗi lần`);
  const orgs = (await db.query('SELECT id, name, quota FROM organizations')).rows;
  const byName = new Map(orgs.map((o) => [o.name.trim().toLowerCase(), o]));
  let defaultOrg = null;
  if (defaultOrgId !== null) {
    defaultOrg = orgs.find((o) => o.id === defaultOrgId);
    if (!defaultOrg) throw new AppError(400, 'ORG_NOT_FOUND', 'Tổ chức mời mặc định không tồn tại');
  }
  const s = await getSettings();
  const counts = (await db.query(`SELECT inviter_org_id, count(*)::int AS n FROM guests WHERE type = 'invited' GROUP BY inviter_org_id`)).rows;
  let invitedTotal = counts.reduce((sum, r) => sum + r.n, 0);
  const perOrg = new Map(counts.map((r) => [r.inviter_org_id, r.n]));

  const checked = rows.map(({ row, data: raw }) => ({ row, raw, ...validateGuest(raw, { invitedOptional: true }) }));
  const fileEmails = [...new Set(checked.map((c) => c.data.email).filter(Boolean))];
  const taken = new Set((await db.query('SELECT lower(email) AS e FROM guests WHERE lower(email) = ANY($1)', [fileEmails])).rows.map((r) => r.e));
  const seen = new Map();

  const results = checked.map(({ row, raw, data, errors }) => {
    const msgs = Object.values(errors);
    const orgName = String(raw.inviter_org || '').trim();
    const org = orgName ? byName.get(orgName.toLowerCase()) : defaultOrg;
    if (!org) msgs.push(orgName ? `Tổ chức mời "${orgName}" không tồn tại` : 'Thiếu tổ chức mời (điền cột "Tổ chức mời" hoặc chọn tổ chức mời mặc định)');
    if (data.email && !errors.email) {
      if (taken.has(data.email)) msgs.push('Email đã có trong hệ thống');
      else if (seen.has(data.email)) msgs.push(`Email trùng với dòng ${seen.get(data.email)}`);
      else seen.set(data.email, row);
    }
    if (!msgs.length) {
      if (invitedTotal >= s.max_invited) msgs.push(`Vượt giới hạn ${s.max_invited} khách mời (có thể tăng trong Cài đặt)`);
      else if (org.quota !== null && (perOrg.get(org.id) || 0) >= org.quota) msgs.push(`${org.name} đã dùng hết hạn mức ${org.quota} khách mời`);
      else { invitedTotal++; perOrg.set(org.id, (perOrg.get(org.id) || 0) + 1); }
    }
    return { row, data, org, msgs };
  });

  let created = 0;
  if (!dryRun) {
    for (const r of results.filter((x) => !x.msgs.length)) {
      try {
        await createInvited({ ...r.data, inviter_org_id: r.org.id }, userId, sendEmail);
        created++;
      } catch (err) {
        if (!err.status) throw err;
        r.msgs.push(err.message); // vd có người khác vừa thêm cùng email
      }
    }
  }
  const ok = results.filter((r) => !r.msgs.length);
  return {
    dry_run: dryRun,
    total: rows.length,
    valid: ok.length, // dry_run: số dòng sẽ được tạo; import: số dòng đã tạo (= created)
    created,
    without_email: ok.filter((r) => !r.data.email).length,
    skipped: results.filter((r) => r.msgs.length).map((r) => ({ row: r.row, error: r.msgs.join('; '), errors: r.msgs })),
  };
}

module.exports = {
  AppError, importInvited, serialize, getGuest, findGuestByEmail, registrationState, registerPublic, createInvited, createWalkin,
  approve, reject, checkIn, scan, undoCheckin, search, list, listAll, update, remove, stats, summary, queueReminders,
};
