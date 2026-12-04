'use strict';

// Tài liệu hội thảo đính kèm trong Email #6 (gửi sau check-in).
// Lưu trong thư mục DOCS_DIR (docker: ./data/tai-lieu). Mọi file trong thư mục đều được đính kèm.
const fs = require('fs/promises');
const path = require('path');

const DOCS_DIR = process.env.DOCS_DIR || path.join(__dirname, '..', '..', 'data', 'tai-lieu');
// Gmail nhận tối đa 25 MB/email, Outlook 20 MB; base64 làm tăng ~33% → giới hạn tổng file 14 MB cho an toàn.
// Vượt mức này vẫn lưu được, nhưng email chỉ gửi link tải thay vì đính kèm.
const MAX_TOTAL_BYTES = 14 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;
const ALLOWED_EXT = ['.pdf', '.pptx', '.ppt', '.docx', '.doc', '.xlsx', '.zip'];

function safeName(name) {
  const base = path.basename(String(name || '')).normalize('NFC').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim();
  if (!base || base.startsWith('.')) return null;
  return ALLOWED_EXT.includes(path.extname(base).toLowerCase()) ? base : null;
}

async function list() {
  await fs.mkdir(DOCS_DIR, { recursive: true });
  const names = (await fs.readdir(DOCS_DIR)).filter((n) => safeName(n) === n).sort((a, b) => a.localeCompare(b, 'vi'));
  const items = [];
  for (const name of names) {
    const st = await fs.stat(path.join(DOCS_DIR, name));
    if (st.isFile()) items.push({ name, size: st.size, updated_at: st.mtime.toISOString() });
  }
  const total = items.reduce((s, f) => s + f.size, 0);
  return { items, total_size: total, max_total_size: MAX_TOTAL_BYTES, within_limit: total <= MAX_TOTAL_BYTES, allowed_ext: ALLOWED_EXT };
}

/** Danh sách attachment cho nodemailer; rỗng nếu không có file hoặc vượt giới hạn (kèm cảnh báo). */
async function attachments() {
  const l = await list();
  if (!l.items.length) return { files: [], total: 0, warning: null };
  if (!l.within_limit) {
    // Vượt giới hạn → không đính kèm; email chỉ gửi link tải (/tai-lieu/<mã khách>)
    return { files: [], total: l.items.length, warning: `Tổng dung lượng tài liệu ${(l.total_size / 1048576).toFixed(1)} MB vượt ${(MAX_TOTAL_BYTES / 1048576).toFixed(0)} MB — chỉ gửi link tải` };
  }
  return { files: l.items.map((f) => ({ filename: f.name, path: path.join(DOCS_DIR, f.name) })), total: l.items.length, warning: null };
}

async function save(originalName, buffer) {
  // multer giải mã tên file theo latin1 → chuyển lại UTF-8 để giữ tiếng Việt
  const decoded = Buffer.from(originalName, 'latin1').toString('utf8');
  const name = safeName(decoded.includes('�') ? originalName : decoded);
  if (!name) {
    const err = new Error(`Chỉ nhận file ${ALLOWED_EXT.join(', ')}`);
    err.status = 400; err.code = 'BAD_FILE_TYPE';
    throw err;
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    const err = new Error(`File tối đa ${MAX_UPLOAD_BYTES / 1048576} MB`);
    err.status = 413; err.code = 'TOO_LARGE';
    throw err;
  }
  const tmp = path.join(DOCS_DIR, `.upload-${Date.now()}`);
  await fs.writeFile(tmp, buffer);
  await fs.rename(tmp, path.join(DOCS_DIR, name));
  return name;
}

async function remove(name) {
  const n = safeName(name);
  if (!n || n !== path.basename(String(name))) return false;
  try { await fs.unlink(path.join(DOCS_DIR, n)); return true; } catch { return false; }
}

/** Đường dẫn tuyệt đối tới file hợp lệ trong DOCS_DIR, hoặc null */
async function filePath(name) {
  const n = safeName(name);
  if (!n || n !== path.basename(String(name))) return null;
  const p = path.join(DOCS_DIR, n);
  try { return (await fs.stat(p)).isFile() ? p : null; } catch { return null; }
}

module.exports = { list, attachments, save, remove, filePath, MAX_TOTAL_BYTES, MAX_UPLOAD_BYTES, DOCS_DIR };
