'use strict';

const { SALUTATIONS, CHANNELS, INTERESTS } = require('../constants');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function str(v, max = 200) {
  if (v === undefined || v === null) return '';
  return String(v).replace(/\s+/g, ' ').trim().slice(0, max);
}

function arr(v) {
  if (v === undefined || v === null || v === '') return [];
  return (Array.isArray(v) ? v : [v]).map((x) => String(x).trim()).filter(Boolean);
}

/** Chuẩn hoá số điện thoại VN: bỏ khoảng trắng/dấu, +84 -> 0 */
function normalizePhone(v) {
  let p = String(v || '').replace(/[\s.\-()]/g, '');
  if (p.startsWith('+84')) p = '0' + p.slice(3);
  else if (p.startsWith('84') && p.length === 11) p = '0' + p.slice(2);
  // Excel lưu SĐT dạng số làm mất số 0 đầu: 908176270 -> 0908176270
  else if (/^[35789]\d{8}$/.test(p)) p = '0' + p;
  return p;
}

/** Số VN: di động/cố định 10 số bắt đầu bằng 0 (03,05,07,08,09 di động; 02x cố định). Khách quốc tế: bắt buộc dạng +<mã quốc gia>. */
function isValidPhone(p) {
  return /^0[235789]\d{8}$/.test(p) || /^\+(?!84)\d{8,15}$/.test(p);
}

/**
 * Kiểm tra dữ liệu khách.
 * opts.requireSurvey: bắt buộc kênh + nội dung quan tâm (form public)
 * opts.requireConsent: bắt buộc tick đồng ý
 * opts.partial: chỉ kiểm tra trường có mặt (PATCH)
 * opts.invitedOptional: khách mời BTC được để trống đơn vị, chức vụ, email, SĐT (khách chốt 22/12/2026); email trống -> null
 * Trả về { data, errors } — errors: { field: message }
 */
function validateGuest(input, opts = {}) {
  const { requireSurvey = false, requireConsent = false, partial = false, invitedOptional = false } = opts;
  const errors = {};
  const data = {};
  const has = (k) => !partial || Object.prototype.hasOwnProperty.call(input, k);

  if (has('salutation')) {
    data.salutation = str(input.salutation, 10);
    if (!SALUTATIONS.includes(data.salutation)) errors.salutation = 'Vui lòng chọn danh xưng';
  }
  if (has('full_name')) {
    data.full_name = str(input.full_name, 120);
    if (data.full_name.length < 2) errors.full_name = 'Vui lòng nhập họ và tên';
  }
  if (has('organization')) {
    data.organization = str(input.organization, 200);
    if (!data.organization && !invitedOptional) errors.organization = 'Vui lòng nhập đơn vị công tác';
  }
  if (has('position')) {
    data.position = str(input.position, 120);
    if (!data.position && !invitedOptional) errors.position = 'Vui lòng nhập chức vụ';
  }
  if (has('phone')) {
    data.phone = normalizePhone(input.phone);
    if (!(invitedOptional && !data.phone) && !isValidPhone(data.phone)) errors.phone = 'Số điện thoại không hợp lệ (VD: 0901234567; số nước ngoài ghi dạng +mã quốc gia)';
  }
  if (has('email')) {
    data.email = str(input.email, 160).toLowerCase();
    if (invitedOptional && !data.email) data.email = null;
    else if (!EMAIL_RE.test(data.email)) errors.email = 'Email không hợp lệ';
  }

  if (has('channels') || requireSurvey) {
    data.channels = arr(input.channels).filter((c) => CHANNELS.includes(c));
    data.channel_other = data.channels.includes('Khác') ? str(input.channel_other, 200) || null : null;
    if (requireSurvey && data.channels.length === 0) errors.channels = 'Vui lòng chọn ít nhất một kênh';
    if (data.channels.includes('Khác') && !data.channel_other && requireSurvey) errors.channel_other = 'Vui lòng ghi rõ kênh khác';
  }
  if (has('interests') || requireSurvey) {
    data.interests = arr(input.interests).filter((c) => INTERESTS.includes(c));
    data.interest_other = data.interests.includes('Khác') ? str(input.interest_other, 300) || null : null;
    if (requireSurvey && data.interests.length === 0) errors.interests = 'Vui lòng chọn ít nhất một nội dung quan tâm';
    if (data.interests.includes('Khác') && !data.interest_other && requireSurvey) errors.interest_other = 'Vui lòng ghi rõ nội dung khác';
  }

  if (requireConsent) {
    const c = input.consent;
    if (!(c === true || c === 'on' || c === 'true' || c === '1')) errors.consent = 'Vui lòng đồng ý với điều khoản xử lý dữ liệu cá nhân';
  }

  if (has('note')) data.note = str(input.note, 1000) || null;

  return { data, errors };
}

module.exports = { validateGuest, normalizePhone, str, arr };
