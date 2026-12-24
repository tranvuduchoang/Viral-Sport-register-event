'use strict';

// Hàng đợi email lưu trong DB: không mất email khi SMTP lỗi / server khởi động lại; tự thử lại 3 lần.
const nodemailer = require('nodemailer');
const config = require('../config');
const db = require('../db');
const { render, TEMPLATES } = require('./emails');
const { qrPng } = require('./qr');
const { getSettings } = require('../settings');
const documents = require('./documents');

const MAX_ATTEMPTS = 3;
const POLL_MS = 2000;
const GAP_MS = 300; // giãn cách giữa 2 email để tránh bị nhà cung cấp chặn

const transporter = nodemailer.createTransport({
  host: config.mail.host,
  port: config.mail.port,
  secure: config.mail.secure,
  auth: config.mail.user ? { user: config.mail.user, pass: config.mail.pass } : undefined,
  pool: true,
  maxConnections: 2,
});

/** Xếp email vào hàng đợi. client: db hoặc client trong transaction. */
async function enqueue(client, guestId, template, toEmail) {
  if (!TEMPLATES[template]) throw new Error(`Mẫu email không tồn tại: ${template}`);
  if (!toEmail) return null; // khách mời chưa có email: không gửi gì
  const { rows } = await client.query(
    'INSERT INTO email_queue (guest_id, template, to_email) VALUES ($1, $2, $3) RETURNING id',
    [guestId, template, toEmail]
  );
  kick();
  return rows[0].id;
}

async function loadGuest(id) {
  const { rows } = await db.query(
    `SELECT g.*, o.name AS inviter_org_name FROM guests g LEFT JOIN organizations o ON o.id = g.inviter_org_id WHERE g.id = $1`,
    [id]
  );
  return rows[0];
}

/**
 * Email đã xếp hàng nhưng trạng thái khách đổi trước khi gửi (vd duyệt rồi từ chối ngay) → bỏ qua,
 * tránh gửi QR cho khách đã bị từ chối hoặc gửi 2 thông điệp trái nhau (review Codex #4).
 */
function staleReason(template, g) {
  switch (template) {
    case 'confirm':
    case 'invite':
      return g.status !== 'approved' ? 'Khách không còn ở trạng thái đã duyệt' : null;
    case 'reminder':
      if (g.status !== 'approved') return 'Khách không còn ở trạng thái đã duyệt';
      return g.checked_in_at ? 'Khách đã check-in' : null;
    case 'reject':
      return g.status !== 'rejected' ? 'Khách không còn ở trạng thái từ chối' : null;
    case 'received':
      return g.status === 'rejected' ? 'Khách đã bị từ chối' : null;
    case 'docs':
      return g.checked_in_at ? null : 'Khách chưa check-in (đã huỷ check-in?)';
    default:
      return null;
  }
}

/** Trả về null nếu đã gửi, hoặc chuỗi lý do nếu bỏ qua */
async function sendOne(job) {
  const guest = await loadGuest(job.guest_id);
  if (!guest) throw Object.assign(new Error('Khách không còn tồn tại'), { permanent: true });
  const stale = staleReason(job.template, guest);
  if (stale) return stale;
  const settings = await getSettings();
  const attachments = [];
  if (job.template === 'docs') {
    const docs = await documents.attachments();
    if (docs.warning) console.warn(`[mail] #${job.id}: ${docs.warning}`);
    attachments.push(...docs.files);
    guest.attached_docs = docs.files.map((f) => f.filename);
    guest.has_docs = docs.total > 0; // có tài liệu (đính kèm được hoặc chỉ gửi link)
  }
  const msg = render(job.template, guest, settings);
  if (msg.qr) {
    attachments.push({ filename: `QR-${guest.code}.png`, content: await qrPng(guest.qr_token), cid: 'qrcode', contentType: 'image/png' });
  }
  attachments.push(...msg.files); // vd Email #5: ảnh + PDF lịch làm việc
  await transporter.sendMail({
    from: config.mail.from,
    to: { name: guest.full_name, address: job.to_email },
    subject: msg.subject,
    html: msg.html,
    text: msg.text,
    attachments,
  });
  // Chỉ coi là "đã gửi tài liệu" khi email thực sự có tài liệu/link — để admin gửi bù được (review Codex #8)
  if (job.template === 'docs' && (guest.has_docs || settings.docs_url)) {
    await db.query('UPDATE guests SET docs_sent_at = now() WHERE id = $1', [guest.id]);
  }
  return null;
}

// Job "sending" quá thời hạn này coi như tiến trình gửi đã chết → đưa lại hàng đợi (review Codex #5).
// Bảo đảm: gửi ÍT NHẤT một lần (hiếm khi có thể trùng nếu server chết đúng lúc SMTP vừa nhận thư).
const LEASE_MINUTES = 10;

let running = false;
let timer = null;

async function claimNext() {
  const { rows } = await db.query(
    `UPDATE email_queue SET status = 'sending', attempts = attempts + 1, locked_at = now()
     WHERE id = (SELECT id FROM email_queue WHERE status = 'queued' AND next_try_at <= now()
                 ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
     RETURNING *`
  );
  return rows[0];
}

async function work() {
  if (running) return;
  running = true;
  try {
    for (;;) {
      const job = await claimNext();
      if (!job) break;
      try {
        const skipped = await sendOne(job);
        if (skipped) {
          await db.query(`UPDATE email_queue SET status = 'skipped', last_error = $2, locked_at = NULL WHERE id = $1`, [job.id, skipped]);
          console.log(`[mail] – #${job.id} ${job.template} bỏ qua: ${skipped}`);
          continue;
        }
        await db.query(`UPDATE email_queue SET status = 'sent', sent_at = now(), last_error = NULL, locked_at = NULL WHERE id = $1`, [job.id]);
        console.log(`[mail] ✓ #${job.id} ${job.template} -> ${job.to_email}`);
      } catch (err) {
        const final = err.permanent || job.attempts >= MAX_ATTEMPTS;
        await db.query(
          `UPDATE email_queue SET status = $2, last_error = $3, locked_at = NULL, next_try_at = now() + make_interval(secs => $4::int) WHERE id = $1`,
          [job.id, final ? 'failed' : 'queued', String(err.message || err).slice(0, 500), 60 * job.attempts]
        );
        console.error(`[mail] ✗ #${job.id} ${job.template} -> ${job.to_email} (lần ${job.attempts}): ${err.message}`);
      }
      await new Promise((r) => setTimeout(r, GAP_MS));
    }
  } catch (err) {
    console.error('[mail] lỗi worker:', err.message);
  } finally {
    running = false;
  }
}

function kick() {
  setImmediate(work);
}

async function reclaimExpired() {
  const { rowCount } = await db.query(
    `UPDATE email_queue SET status = 'queued', locked_at = NULL
     WHERE status = 'sending' AND (locked_at IS NULL OR locked_at < now() - make_interval(mins => $1::int))`,
    [LEASE_MINUTES]
  );
  if (rowCount) console.warn(`[mail] thu hồi ${rowCount} email gửi dở quá ${LEASE_MINUTES} phút`);
}

async function start() {
  await reclaimExpired();
  timer = setInterval(() => { reclaimExpired().catch(() => {}); work(); }, POLL_MS);
  kick();
}

function stop() {
  if (timer) clearInterval(timer);
}

async function retry(id) {
  const { rowCount } = await db.query(
    `UPDATE email_queue SET status = 'queued', attempts = 0, next_try_at = now(), last_error = NULL WHERE id = $1 AND status = 'failed'`,
    [id]
  );
  kick();
  return rowCount > 0;
}

module.exports = { enqueue, start, stop, retry, kick };
