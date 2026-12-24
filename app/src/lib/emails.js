'use strict';

// Mẫu email — nội dung theo docs/03-MAU-EMAIL.md. Sửa nội dung ở đây phải cập nhật cả file docs.
const path = require('path');
const config = require('../config');
const { EVENT } = require('../constants');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const fmtTime = (d) => new Intl.DateTimeFormat('vi-VN', { timeZone: config.timezone, hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(d));

const C = { blue: '#1B3A8C', green: '#3FA34D', orange: '#F26A21', text: '#1f2937', muted: '#6b7280', bg: '#F5F7FB' };

function eventBox() {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};border-left:4px solid ${C.blue};border-radius:6px;margin:18px 0">
    <tr><td style="padding:14px 18px;font-size:14px;line-height:1.7;color:${C.text}">
      <b>Thời gian:</b> ${esc(EVENT.time)} (đón tiếp từ 07:30)<br>
      <b>Địa điểm:</b> ${esc(EVENT.venue)}, ${esc(EVENT.address)}<br>
      <b>Đơn vị tổ chức:</b> ${esc(EVENT.organizer)}<br>
      <b>Đơn vị thực hiện:</b> ${esc(EVENT.executor)}
    </td></tr>
  </table>`;
}

function qrBlock(g) {
  return `
  <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:18px auto;text-align:center">
    <tr><td style="padding:16px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;text-align:center">
      <img src="cid:qrcode" width="220" height="220" alt="Mã QR check-in ${esc(g.code)}" style="display:block;margin:0 auto">
      <div style="font-size:18px;font-weight:bold;letter-spacing:1px;color:${C.blue};margin-top:8px">${esc(g.code)}</div>
      <div style="font-size:12px;color:${C.muted};margin-top:4px">
        Không xem được ảnh? <a href="${esc(config.baseUrl)}/qr/${esc(g.qr_token)}" style="color:${C.blue}">Mở mã QR trực tuyến</a>
      </div>
    </td></tr>
  </table>`;
}

function signature(settings) {
  const hotline = settings.hotline ? ` | Hotline: ${esc(settings.hotline)}` : '';
  return `
  <p style="margin:24px 0 0">Trân trọng,</p>
  <p style="margin:6px 0 0"><b style="color:${C.blue}">BAN TỔ CHỨC HỘI THẢO</b><br>
  <span style="color:${C.muted};font-size:13px">${esc(EVENT.organizer)}<br>
  Email: <a href="mailto:${esc(EVENT.contactEmail)}" style="color:${C.blue}">${esc(EVENT.contactEmail)}</a>${hotline}</span></p>`;
}

function layout(bodyHtml, settings) {
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${C.bg};font-family:Arial,Helvetica,sans-serif;color:${C.text}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg}"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#fff;border-radius:12px;overflow:hidden">
    <tr><td style="background:${C.blue};padding:20px 28px;color:#fff">
      <div style="font-size:12px;letter-spacing:1px;opacity:.85">HỘI THẢO KHOA HỌC · 25/12/2026</div>
      <div style="font-size:16px;font-weight:bold;line-height:1.4;margin-top:6px">${esc(EVENT.title)}</div>
    </td></tr>
    <tr><td style="height:4px;background:${C.orange}"></td></tr>
    <tr><td style="padding:24px 28px;font-size:15px;line-height:1.65">
      ${bodyHtml}
      ${signature(settings)}
    </td></tr>
    <tr><td style="padding:14px 28px;background:#fafafa;color:${C.muted};font-size:12px;line-height:1.5">
      Đây là email tự động từ hệ thống đăng ký hội thảo. Vui lòng không chia sẻ mã QR cho người khác.
    </td></tr>
  </table>
</td></tr></table></body></html>`;
}

// Lịch làm việc hội thảo (ảnh + PDF) — gửi kèm Email #5. File nằm trong app/public/lich-lam-viec/
// nên vừa đính kèm được, vừa xem trực tuyến được tại ${BASE_URL}/lich-lam-viec/...
const SCHEDULE_DIR = path.join(__dirname, '..', '..', 'public', 'lich-lam-viec');
const SCHEDULE_FILES = [
  { filename: 'Lich-lam-viec-Hoi-thao-25-12-2026.jpg', path: path.join(SCHEDULE_DIR, 'lich-lam-viec-hoi-thao.jpg'), cid: 'lichlamviec', contentType: 'image/jpeg' },
  { filename: 'Lịch làm việc Hội thảo khoa học 25-12-2026.pdf', path: path.join(SCHEDULE_DIR, 'lich-lam-viec-hoi-thao.pdf'), contentType: 'application/pdf' },
];

function scheduleBlock() {
  const img = `${config.baseUrl}/lich-lam-viec/lich-lam-viec-hoi-thao.jpg`;
  const pdf = `${config.baseUrl}/lich-lam-viec/lich-lam-viec-hoi-thao.pdf`;
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 8px;border-top:1px solid #e5e7eb">
    <tr><td style="padding-top:20px;text-align:center">
      <div style="font-size:17px;font-weight:bold;color:${C.blue};letter-spacing:.5px">LỊCH LÀM VIỆC HỘI THẢO</div>
      <div style="font-size:13px;color:${C.muted};margin:4px 0 14px">Chương trình chi tiết ngày 25/12/2026 — bản PDF được đính kèm theo email này</div>
      <a href="${esc(img)}" style="text-decoration:none"><img src="cid:lichlamviec" width="584" alt="Lịch làm việc Hội thảo khoa học ngày 25/12/2026" style="display:block;width:100%;max-width:584px;height:auto;margin:0 auto;border:0;border-radius:6px"></a>
      <div style="font-size:13px;margin-top:12px">
        <a href="${esc(img)}" style="color:${C.blue}">Xem ảnh kích thước lớn</a> &nbsp;·&nbsp;
        <a href="${esc(pdf)}" style="color:${C.blue}">Tải lịch làm việc (PDF)</a>
      </div>
    </td></tr>
  </table>`;
}

// Email #6: đính kèm nếu vừa dung lượng (kèm link dự phòng); vượt giới hạn → chỉ gửi link tải.
function docsSection(g, s) {
  const attached = g.attached_docs || [];
  const link = s.docs_url || (g.has_docs ? `${config.baseUrl}/tai-lieu/${g.qr_token}` : '');
  const button = link ? `
    <p style="text-align:center;margin:22px 0"><a href="${esc(link)}" style="display:inline-block;background:${C.orange};color:#fff;text-decoration:none;font-weight:bold;padding:12px 26px;border-radius:8px">Tải tài liệu hội thảo</a></p>
    <p style="font-size:12px;color:${C.muted};word-break:break-all">Hoặc truy cập: ${esc(link)}</p>` : '';
  if (attached.length) {
    return `<p>Ban Tổ chức trân trọng gửi kèm theo email này tài liệu hội thảo:</p>
      <ul style="padding-left:20px">${attached.map((n) => `<li>📎 ${esc(n)}</li>`).join('')}</ul>
      ${link ? `<p>Trường hợp không mở được tệp đính kèm, ${esc(g.salutation)} vui lòng tải tài liệu qua đường dẫn sau:</p>${button}` : ''}`;
  }
  if (link) {
    return `<p>Tài liệu hội thảo được gửi tới ${esc(g.salutation)} qua đường dẫn sau:</p>${button}`;
  }
  return `<p>Tài liệu hội thảo sẽ được Ban Tổ chức gửi tới ${esc(g.salutation)} trong thời gian sớm nhất.</p>`;
}

const greet = (g) => `<p style="margin:0 0 12px">Kính gửi ${esc(g.salutation)} <b>${esc(g.full_name)}</b>,${
  g.position || g.organization ? `<br><span style="color:${C.muted};font-size:14px">${esc([g.position, g.organization].filter(Boolean).join(' — '))}</span>` : ''
}</p>`;

const TEMPLATES = {
  // #1
  received: {
    label: 'Đã nhận đăng ký',
    qr: false,
    subject: (g) => `[Hội thảo 25/12] Ban Tổ chức đã nhận thông tin đăng ký của ${g.salutation} ${g.full_name}`,
    body: (g) => `${greet(g)}
      <p>Ban Tổ chức Hội thảo khoa học <b>"${esc(EVENT.title)}"</b> trân trọng cảm ơn ${esc(g.salutation)} đã quan tâm và đăng ký tham dự.</p>
      <p>Thông tin đăng ký của ${esc(g.salutation)} (mã <b>${esc(g.code)}</b>) đã được ghi nhận và đang trong quá trình xét duyệt. Ban Tổ chức sẽ gửi thư xác nhận kèm <b>mã QR check-in</b> đến địa chỉ email này ngay khi hoàn tất.</p>
      <p>Do số lượng chỗ ngồi có hạn, việc xét duyệt được thực hiện theo thứ tự đăng ký và mức độ phù hợp với nội dung hội thảo. Rất mong ${esc(g.salutation)} thông cảm.</p>
      ${eventBox()}`,
  },
  // #2
  confirm: {
    label: 'Xác nhận tham dự + QR',
    qr: true,
    subject: (g) => `[Hội thảo 25/12] Xác nhận tham dự & mã QR check-in — ${g.salutation} ${g.full_name}`,
    body: (g) => `${greet(g)}
      <p>Ban Tổ chức trân trọng thông báo đăng ký tham dự Hội thảo khoa học của ${esc(g.salutation)} <b style="color:${C.green}">đã được xác nhận</b>.</p>
      ${qrBlock(g)}
      <p>Khi đến hội thảo, kính mong ${esc(g.salutation)} vui lòng <b>xuất trình mã QR trên</b> (trên điện thoại hoặc bản in) tại bàn đón tiếp để check-in. Sau khi check-in thành công, tài liệu hội thảo sẽ được gửi tới email của ${esc(g.salutation)}.</p>
      <p>Trường hợp không xuất trình được mã QR, ${esc(g.salutation)} chỉ cần cung cấp họ tên hoặc số điện thoại đã đăng ký, Ban Tổ chức sẽ hỗ trợ check-in.</p>
      ${eventBox()}
      <p>Sự hiện diện của ${esc(g.salutation)} là niềm vinh dự và góp phần quan trọng vào thành công của Hội thảo.</p>`,
  },
  // #3
  reject: {
    label: 'Thông báo chưa thể sắp xếp chỗ',
    qr: false,
    subject: (g) => `[Hội thảo 25/12] Thông báo về đăng ký tham dự của ${g.salutation} ${g.full_name}`,
    body: (g) => `${greet(g)}
      <p>Ban Tổ chức Hội thảo khoa học trân trọng cảm ơn ${esc(g.salutation)} đã quan tâm và đăng ký tham dự (mã <b>${esc(g.code)}</b>).</p>
      <p>Do số lượng chỗ ngồi tại hội trường có hạn và số lượng đăng ký đã vượt quá khả năng đón tiếp, Ban Tổ chức rất lấy làm tiếc <b>chưa thể sắp xếp chỗ tham dự</b> cho ${esc(g.salutation)} trong lần này. Thông tin của ${esc(g.salutation)} sẽ được lưu lại; trong trường hợp có chỗ trống, Ban Tổ chức sẽ chủ động liên hệ.</p>
      <p>Ban Tổ chức rất mong tiếp tục nhận được sự quan tâm, đồng hành của ${esc(g.salutation)} trong các hoạt động tiếp theo.</p>`,
  },
  // #4
  invite: {
    label: 'Thư mời khách mời BTC + QR',
    qr: true,
    subject: (g) => `[Thư mời] Hội thảo khoa học ngày 25/12/2026 — Kính mời ${g.salutation} ${g.full_name}`,
    body: (g) => `${greet(g)}
      <p>Thực hiện kế hoạch triển khai nhiệm vụ khoa học và công nghệ cấp Bộ năm 2026–2027 (Mã số: ${esc(EVENT.missionCode)}), Khoa Quản lý Thể dục Thể thao – Trường Đại học Thể dục Thể thao TP.HCM${
        g.inviter_org_name ? ` phối hợp cùng <b>${esc(g.inviter_org_name)}</b>` : ''
      } <b>trân trọng kính mời ${esc(g.salutation)}</b> đến tham dự Hội thảo khoa học:</p>
      <p style="text-align:center;font-weight:bold;color:${C.blue};font-size:16px;line-height:1.5;margin:18px 8px">"${esc(EVENT.title.toUpperCase())}"</p>
      ${eventBox()}
      ${qrBlock(g)}
      <p>Kính mong ${esc(g.salutation)} xuất trình mã QR trên tại bàn đón tiếp để Ban Tổ chức được đón tiếp chu đáo. Sự hiện diện và những ý kiến đóng góp quý báu của ${esc(g.salutation)} sẽ góp phần quan trọng vào thành công của Hội thảo.</p>
      <p>Rất hân hạnh được đón tiếp ${esc(g.salutation)}!</p>`,
  },
  // #5
  reminder: {
    label: 'Nhắc lịch',
    qr: true,
    files: SCHEDULE_FILES,
    subject: () => '[Nhắc lịch] Hội thảo khoa học diễn ra vào sáng mai 25/12/2026',
    // Giờ lấy từ file "LỊCH LÀM VIỆC HỘI THẢO KHOA HỌC" (bản 24/12): đón khách 07:00–07:25, khai mạc 07:30, bế mạc 11:15–11:30
    body: (g) => `${greet(g)}
      <p>Ban Tổ chức trân trọng nhắc ${esc(g.salutation)} về Hội thảo khoa học sẽ diễn ra vào <b>sáng mai, thứ Sáu ngày 25/12/2026, từ 07:30 đến 11:30</b>.</p>
      <ul style="padding-left:20px">
        <li><b>Đón khách &amp; check-in:</b> 07:00 – 07:25</li>
        <li><b>Phát biểu khai mạc:</b> 07:30</li>
        <li><b>Bế mạc, chụp ảnh lưu niệm:</b> 11:15 – 11:30</li>
        <li><b>Địa điểm:</b> Hội trường S2.01, SIHUB — ${esc(EVENT.address)}</li>
      </ul>
      <p>Mã QR check-in của ${esc(g.salutation)}:</p>
      ${qrBlock(g)}
      <p>Để công tác đón tiếp diễn ra thuận lợi, kính mong ${esc(g.salutation)} đến sớm trước giờ khai mạc khoảng 15 phút.</p>
      ${scheduleBlock()}
      <p>Rất hân hạnh được đón tiếp ${esc(g.salutation)}!</p>`,
  },
  // #6
  docs: {
    label: 'Cảm ơn & tài liệu',
    qr: false,
    subject: (g) => `[Hội thảo 25/12] Chào mừng ${g.salutation} ${g.full_name} — Tài liệu hội thảo`,
    body: (g, s) => `${greet(g)}
      <p>Ban Tổ chức trân trọng cảm ơn ${esc(g.salutation)} đã có mặt tại Hội thảo khoa học${g.checked_in_at ? ` (check-in lúc <b>${esc(fmtTime(g.checked_in_at))}</b>)` : ''}.</p>
      ${docsSection(g, s)}
      <p>Kính chúc ${esc(g.salutation)} có một buổi hội thảo bổ ích, nhiều kết nối và cơ hội hợp tác.</p>`,
  },
};

function htmlToText(html) {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h\d)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/gi, '$2 ($1)')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();
}

/** g: hàng guest (kèm inviter_org_name), s: settings */
function render(template, g, s) {
  const t = TEMPLATES[template];
  if (!t) throw new Error(`Mẫu email không tồn tại: ${template}`);
  const html = layout(t.body(g, s), s);
  return { subject: t.subject(g, s), html, text: htmlToText(html), qr: t.qr, files: t.files || [] };
}

module.exports = { render, TEMPLATES, SCHEDULE_FILES };
