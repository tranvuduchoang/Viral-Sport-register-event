'use strict';

const crypto = require('crypto');
const QRCode = require('qrcode');
const config = require('../config');

function newToken() {
  return crypto.randomBytes(18).toString('base64url'); // 24 ký tự, khó đoán
}

function qrPayload(token) {
  return `${config.qrPrefix}${token}`;
}

/** Tách token từ chuỗi đọc được (chấp nhận "VSHT:xxx", URL .../qr/xxx, hoặc token trần) */
function parseScanned(raw) {
  let s = String(raw || '').trim();
  if (s.startsWith(config.qrPrefix)) s = s.slice(config.qrPrefix.length);
  const m = s.match(/\/qr\/([A-Za-z0-9_-]+)/);
  if (m) s = m[1];
  return /^[A-Za-z0-9_-]{10,64}$/.test(s) ? s : null;
}

async function qrPng(token) {
  return QRCode.toBuffer(qrPayload(token), { type: 'png', width: 480, margin: 2, errorCorrectionLevel: 'M' });
}

async function qrDataUrl(token) {
  return QRCode.toDataURL(qrPayload(token), { width: 480, margin: 2, errorCorrectionLevel: 'M' });
}

module.exports = { newToken, qrPayload, parseScanned, qrPng, qrDataUrl };
