'use strict';

const ExcelJS = require('exceljs');
const config = require('../config');
const { TYPE_LABELS, STATUS_LABELS, CHECKIN_METHOD_LABELS, SALUTATIONS } = require('../constants');

const fmt = (d) => (d ? new Intl.DateTimeFormat('vi-VN', {
  timeZone: config.timezone, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
}).format(new Date(d)) : '');

const HEADER_STYLE = {
  font: { bold: true, color: { argb: 'FFFFFFFF' } },
  fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B3A8C' } },
  alignment: { vertical: 'middle', wrapText: true },
};

function styleHeader(ws) {
  const row = ws.getRow(1);
  row.height = 28;
  row.eachCell((c) => Object.assign(c, HEADER_STYLE));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } };
}

async function exportGuests(guests) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Hệ thống đăng ký hội thảo';
  wb.created = new Date();
  const ws = wb.addWorksheet('Danh sách khách');
  ws.columns = [
    { header: 'STT', key: 'stt', width: 6 },
    { header: 'Mã', key: 'code', width: 10 },
    { header: 'Loại khách', key: 'type', width: 16 },
    { header: 'Trạng thái', key: 'status', width: 14 },
    { header: 'Danh xưng', key: 'salutation', width: 10 },
    { header: 'Họ và tên', key: 'full_name', width: 26 },
    { header: 'Đơn vị công tác', key: 'organization', width: 34 },
    { header: 'Chức vụ', key: 'position', width: 20 },
    { header: 'Số điện thoại', key: 'phone', width: 14 },
    { header: 'Email', key: 'email', width: 30 },
    { header: 'Kênh biết đến', key: 'channels', width: 30 },
    { header: 'Nội dung quan tâm', key: 'interests', width: 50 },
    { header: 'Tổ chức mời', key: 'inviter', width: 22 },
    { header: 'Ngày đăng ký', key: 'created_at', width: 17 },
    { header: 'Ngày duyệt', key: 'approved_at', width: 17 },
    { header: 'Đã check-in', key: 'checked', width: 11 },
    { header: 'Check-in lúc', key: 'checked_in_at', width: 17 },
    { header: 'Cách check-in', key: 'method', width: 13 },
    { header: 'Nhân viên check-in', key: 'by', width: 16 },
    { header: 'Ghi chú', key: 'note', width: 30 },
  ];
  guests.forEach((g, i) => {
    ws.addRow({
      stt: i + 1,
      code: g.code,
      type: TYPE_LABELS[g.type],
      status: STATUS_LABELS[g.status],
      salutation: g.salutation,
      full_name: g.full_name,
      organization: g.organization,
      position: g.position,
      phone: g.phone,
      email: g.email,
      channels: g.channels.map((c) => (c === 'Khác' && g.channel_other ? `Khác: ${g.channel_other}` : c)).join('; '),
      interests: g.interests.map((c) => (c === 'Khác' && g.interest_other ? `Khác: ${g.interest_other}` : c)).join('; '),
      inviter: g.inviter_org ? g.inviter_org.name : '',
      created_at: fmt(g.created_at),
      approved_at: fmt(g.approved_at),
      checked: g.checked_in_at ? 'Có' : 'Chưa',
      checked_in_at: fmt(g.checked_in_at),
      method: CHECKIN_METHOD_LABELS[g.checkin_method] || '',
      by: g.checked_in_by || '',
      note: g.note || '',
    });
  });
  ws.getColumn('phone').numFmt = '@';
  styleHeader(ws);
  return wb.xlsx.writeBuffer();
}

const IMPORT_COLUMNS = [
  { header: 'Danh xưng (Ông/Bà)', key: 'salutation', width: 18 },
  { header: 'Họ và tên', key: 'full_name', width: 26 },
  { header: 'Đơn vị công tác', key: 'organization', width: 34 },
  { header: 'Chức vụ', key: 'position', width: 22 },
  { header: 'Số điện thoại', key: 'phone', width: 16 },
  { header: 'Email', key: 'email', width: 30 },
  { header: 'Tổ chức mời', key: 'inviter_org', width: 24 },
  { header: 'Ghi chú', key: 'note', width: 30 },
];

async function invitedTemplate(orgNames) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Khách mời');
  ws.columns = IMPORT_COLUMNS;
  ws.addRow({ salutation: 'Ông', full_name: 'Nguyễn Văn A', organization: 'Trường Đại học ...', position: 'Trưởng khoa', phone: '0901234567', email: 'nguyenvana@example.com', inviter_org: orgNames[0] || 'Tổ chức A', note: '' });
  ws.getColumn('phone').numFmt = '@';
  styleHeader(ws);
  const max = 500;
  for (let r = 2; r <= max; r++) {
    ws.getCell(`A${r}`).dataValidation = { type: 'list', allowBlank: false, formulae: [`"${SALUTATIONS.join(',')}"`] };
    if (orgNames.length) {
      ws.getCell(`G${r}`).dataValidation = { type: 'list', allowBlank: false, formulae: [`"${orgNames.join(',').replace(/"/g, '')}"`] };
    }
  }
  const help = wb.addWorksheet('Hướng dẫn');
  help.getColumn(1).width = 100;
  [
    'HƯỚNG DẪN NHẬP KHÁCH MỜI',
    '1. Nhập mỗi khách một dòng ở sheet "Khách mời", bắt đầu từ dòng 2 (có thể xoá dòng ví dụ).',
    '2. Bắt buộc: Danh xưng (Ông hoặc Bà) và Họ tên.',
    '3. Đơn vị công tác, Chức vụ, SĐT, Email có thể để trống. Khách không có email sẽ KHÔNG nhận thư mời / mã QR; ngày sự kiện nhân viên tìm theo tên để check-in thủ công.',
    '4. "Tổ chức mời" phải trùng tên tổ chức đã tạo trong trang Khách mời BTC: ' + (orgNames.join(', ') || '(chưa có tổ chức)') + '. Có thể để trống nếu chọn "Tổ chức mời mặc định" khi import.',
    '5. Email không được trùng với khách đã có trong hệ thống hoặc trùng giữa các dòng.',
    '6. Nên bấm "Kiểm tra file" trước để xem lỗi; chỉ khi bấm "Import" hệ thống mới tạo khách và gửi thư mời.',
  ].forEach((t, i) => { help.getCell(`A${i + 1}`).value = t; if (!i) help.getCell('A1').font = { bold: true, size: 14 }; });
  return wb.xlsx.writeBuffer();
}

function cellText(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if (v.text) return String(v.text);
    if (v.richText) return v.richText.map((t) => t.text).join('');
    if (v.result !== undefined) return String(v.result);
    if (v.hyperlink) return String(v.hyperlink).replace(/^mailto:/, '');
  }
  return String(v);
}

/** Đọc file import -> [{ row, data }] */
async function parseInvited(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const out = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const vals = IMPORT_COLUMNS.map((_, i) => cellText(row.getCell(i + 1).value).trim());
    if (vals.every((v) => !v)) return;
    const data = Object.fromEntries(IMPORT_COLUMNS.map((c, i) => [c.key, vals[i]]));
    out.push({ row: n, data });
  });
  return out;
}

module.exports = { exportGuests, invitedTemplate, parseInvited };
