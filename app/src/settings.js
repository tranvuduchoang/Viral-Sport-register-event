'use strict';

const db = require('./db');
const config = require('./config');

const VALIDATORS = {
  max_public: (v) => Number.isInteger(v) && v >= 0 && v <= 10000,
  max_invited: (v) => Number.isInteger(v) && v >= 0 && v <= 10000,
  max_public_total: (v) => Number.isInteger(v) && v >= 0 && v <= 10000,
  registration_deadline: (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v)),
  registration_open: (v) => typeof v === 'boolean',
  walkin_open: (v) => typeof v === 'boolean',
  docs_url: (v) => typeof v === 'string' && (v === '' || /^https?:\/\/\S+$/i.test(v)) && v.length <= 1000,
  hotline: (v) => typeof v === 'string' && v.length <= 50,
  send_reject_email: (v) => typeof v === 'boolean',
};

async function getSettings(client = db) {
  const { rows } = await client.query('SELECT key, value FROM settings');
  const out = { ...config.defaultSettings };
  for (const r of rows) if (r.key in out) out[r.key] = r.value;
  return out;
}

/** Cập nhật một phần; trả về { settings } hoặc ném lỗi có .status=400 */
async function updateSettings(patch) {
  const errors = [];
  const entries = [];
  for (const [key, raw] of Object.entries(patch || {})) {
    if (!(key in VALIDATORS)) continue;
    let value = raw;
    if (key.startsWith('max_')) value = Number(raw);
    if (key === 'registration_deadline' && typeof value === 'string' && !Number.isNaN(Date.parse(value))) {
      value = new Date(value).toISOString();
    }
    if (typeof value === 'string') value = value.trim();
    if (!VALIDATORS[key](value)) errors.push(key);
    else entries.push([key, value]);
  }
  if (errors.length) {
    const err = new Error(`Giá trị không hợp lệ: ${errors.join(', ')}`);
    err.status = 400;
    err.code = 'INVALID_SETTINGS';
    throw err;
  }
  for (const [key, value] of entries) {
    await db.query(
      'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
      [key, JSON.stringify(value)]
    );
  }
  return getSettings();
}

module.exports = { getSettings, updateSettings };
