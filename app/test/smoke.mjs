// Kiểm thử đầu-cuối trên server đang chạy (DB nên trống).
// Chạy: node app/test/smoke.mjs   (BASE=http://localhost:8080 MAILPIT=http://localhost:8025)
// CẢNH BÁO: tạo dữ liệu thật trong DB — chỉ chạy trên môi trường demo/test.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const ExcelJS = createRequire(new URL('../package.json', import.meta.url))('exceljs');

const BASE = process.env.BASE || 'http://localhost:8080';
const MAILPIT = process.env.MAILPIT || 'http://localhost:8025';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
const ok = (name) => { passed++; console.log('  ✓', name); };

function client() {
  let cookie = '';
  async function req(method, path, body, { form = false, raw = false } = {}) {
    const headers = { cookie };
    let payload;
    if (body !== undefined) {
      if (body instanceof FormData) payload = body;
      else if (form) {
        const p = new URLSearchParams();
        for (const [k, v] of Object.entries(body)) (Array.isArray(v) ? v : [v]).forEach((x) => p.append(k, x));
        payload = p;
      } else { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
    }
    const res = await fetch(BASE + path, { method, headers, body: payload, redirect: 'manual' });
    const sc = res.headers.getSetCookie?.() || [];
    if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; ');
    if (raw) return res;
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('json') ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  }
  return { req, login: (u, p) => req('POST', '/login', { username: u, password: p }, { form: true }) };
}

const pub = client();
const admin = client();
const staff = client();

const person = (i, extra = {}) => ({
  salutation: i % 2 ? 'Ông' : 'Bà', full_name: `Nguyễn Văn Thử ${i}`, organization: 'Trường ĐH TDTT TP.HCM',
  position: 'Giảng viên', phone: `0901${String(i).padStart(6, '0')}`, email: `thu${i}.${Date.now()}@example.com`, ...extra,
});

console.log('Form công khai');
let r = await pub.req('GET', '/');
assert.equal(r.status, 200); assert.match(r.data, /Gửi đăng ký/); ok('GET / hiển thị form');

const p1 = person(1, { full_name: 'Nguyễn Văn Đức', email: `duc.${Date.now()}@example.com`, phone: '+84 901 234 567' });
r = await pub.req('POST', '/register', { ...p1, channels: ['Facebook', 'Khác'], channel_other: 'Zalo', interests: ['Nhận diện ý tưởng và phân khúc khởi nghiệp thể thao tiềm năng'], consent: 'on' }, { form: true });
assert.equal(r.status, 200); assert.match(r.data, /Đăng ký thành công/); ok('đăng ký hợp lệ');

r = await pub.req('POST', '/register', { ...p1, email: p1.email.toUpperCase(), channels: 'Website', interests: 'Khác', interest_other: 'x', consent: 'on' }, { form: true });
assert.equal(r.status, 409); ok('email trùng (không phân biệt hoa thường) bị chặn');

r = await pub.req('POST', '/register', { full_name: 'a' }, { form: true });
assert.equal(r.status, 400); assert.match(r.data, /field__err/); ok('thiếu trường -> báo lỗi');

r = await pub.req('POST', '/register', { ...person(2), channels: 'Website', interests: 'Khác', consent: 'on' }, { form: true });
assert.equal(r.status, 400); assert.match(r.data, /ghi rõ nội dung khác/); ok('chọn "Khác" phải ghi rõ');

console.log('Phân quyền');
r = await pub.req('GET', '/api/admin/stats');
assert.equal(r.status, 401); ok('chưa đăng nhập -> 401');
r = await pub.req('GET', '/admin');
assert.equal(r.status, 302); ok('trang admin chuyển về /login');
r = await admin.login('admin', 'sai');
assert.equal(r.status, 401); ok('sai mật khẩu');
r = await admin.login('admin', 'admin123'); assert.equal(r.status, 302);
r = await staff.login('checkin', 'checkin123'); assert.equal(r.status, 302);
r = await staff.req('GET', '/api/admin/stats');
assert.equal(r.status, 403); ok('nhân viên check-in không vào được API admin');

console.log('Duyệt');
r = await admin.req('GET', '/api/admin/guests?q=nguyen%20van%20duc');
assert.equal(r.data.total, 1); const g1 = r.data.items[0];
assert.equal(g1.phone, '0901234567'); assert.equal(g1.status, 'pending'); assert.match(g1.code, /^HT-\d{4}$/);
ok('tìm không dấu + chuẩn hoá SĐT');
r = await admin.req('POST', '/api/admin/guests/approve', { ids: [g1.id] });
assert.equal(r.data.results[0].ok, true); ok('duyệt khách');
r = await admin.req('POST', '/api/admin/guests/approve', { ids: [g1.id] });
assert.equal(r.data.results[0].ok, false); ok('duyệt lại -> báo đã duyệt');

console.log('Giới hạn 150 (tạm hạ xuống 1)');
await admin.req('PUT', '/api/admin/settings', { max_public: 1 });
r = await pub.req('POST', '/register', { ...person(3), channels: 'Website', interests: 'Khác', interest_other: 'abc', consent: 'on' }, { form: true });
assert.equal(r.status, 200);
r = await admin.req('GET', '/api/admin/guests?status=waitlist');
assert.equal(r.data.total, 1); const g3 = r.data.items[0]; ok('đủ chỗ -> đơn mới vào danh sách chờ');
r = await admin.req('POST', '/api/admin/guests/approve', { ids: [g3.id] });
assert.equal(r.data.results[0].ok, false); assert.match(r.data.results[0].error, /Đã đủ 1/); ok('không duyệt vượt giới hạn');
r = await admin.req('POST', '/api/admin/guests/reject', { ids: [g3.id], send_email: true });
assert.equal(r.data.results[0].ok, true); ok('từ chối');
await admin.req('PUT', '/api/admin/settings', { max_public: 150 });

console.log('Khách mời BTC');
r = await admin.req('POST', '/api/admin/organizations', { name: `Tổ chức Thử ${Date.now()}`, quota: 1 });
assert.equal(r.status, 201); const org = r.data.organization;
r = await admin.req('POST', '/api/admin/invited', { ...person(4, { full_name: 'Trần Thị Mai' }), inviter_org_id: org.id });
assert.equal(r.status, 201); assert.equal(r.data.guest.status, 'approved'); assert.match(r.data.guest.code, /^KM-/);
const inv = r.data.guest; ok('tạo khách mời (tự duyệt)');
r = await admin.req('POST', '/api/admin/invited', { ...person(5), inviter_org_id: org.id });
assert.equal(r.status, 409); ok('vượt hạn mức tổ chức bị chặn');

console.log('Check-in');
r = await staff.req('GET', '/api/checkin/search?q=tran%20thi%20mai');
assert.ok(r.data.items.some((x) => x.id === inv.id)); ok('tìm kiếm thủ công không dấu');
r = await staff.req('POST', `/api/checkin/guests/${inv.id}`, {});
assert.equal(r.data.result, 'ok'); assert.equal(r.data.guest.checkin_method, 'manual'); ok('check-in thủ công');
r = await staff.req('POST', `/api/checkin/guests/${inv.id}`, {});
assert.equal(r.data.result, 'already'); ok('check-in lại -> already');
r = await staff.req('POST', '/api/checkin/scan', { token: 'VSHT:khongtontai123' });
assert.equal(r.data.result, 'not_found'); ok('QR sai -> not_found');
r = await staff.req('POST', `/api/checkin/guests/${g3.id}`, {});
assert.equal(r.data.result, 'not_approved'); ok('khách bị từ chối -> not_approved');
r = await staff.req('POST', `/api/checkin/guests/${g3.id}`, { force: 'false' });
assert.equal(r.status, 400); ok('force dạng chuỗi "false" bị từ chối (không âm thầm chuyển walk-in)');
r = await staff.req('POST', `/api/checkin/guests/${g3.id}`, { force: true });
assert.equal(r.data.result, 'ok'); assert.equal(r.data.guest.type, 'walkin'); ok('force -> chuyển thành khách tại chỗ');

r = await staff.req('POST', '/api/checkin/walkin', { ...person(6, { full_name: 'Phạm Văn Cường' }), consent: true });
assert.equal(r.status, 201); assert.ok(r.data.guest.checked_in_at); assert.match(r.data.guest.code, /^TC-/); ok('đăng ký tại chỗ + check-in');
r = await staff.req('POST', '/api/checkin/walkin', person(8));
assert.equal(r.status, 400); ok('walk-in thiếu đồng ý dữ liệu cá nhân -> 400');
r = await staff.req('POST', '/api/checkin/walkin', { ...person(7), email: p1.email, consent: true });
assert.equal(r.status, 409); assert.equal(r.data.code, 'EMAIL_EXISTS'); assert.equal(r.data.guest.email, p1.email.toLowerCase()); ok('walk-in email trùng -> trả khách có sẵn');

console.log('Khách tự đăng ký tại chỗ (/tai-cho)');
await admin.req('PUT', '/api/admin/settings', { walkin_open: true });
const selfP = person(9, { full_name: 'Đỗ Tự Đăng Ký' });
r = await pub.req('POST', '/tai-cho', { ...selfP, consent: 'on' }, { form: true });
assert.equal(r.status, 200); assert.match(r.data, /đưa mã QR này cho nhân viên/); assert.match(r.data, /data:image\/png/);
r = await staff.req('GET', `/api/checkin/search?q=${encodeURIComponent('do tu dang ky')}`);
assert.equal(r.data.items[0].checked_in_at, null); ok('tự đăng ký -> hiện QR, CHƯA check-in (phải để nhân viên quét)');
await admin.req('PUT', '/api/admin/settings', { walkin_open: false });

console.log('Bảo mật');
r = await fetch(`${BASE}/api/admin/guests/approve`, { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{"ids":[1]}' });
assert.equal(r.status, 403); ok('CSRF: request từ origin lạ bị chặn');
r = await fetch(`${BASE}/`, { method: 'HEAD' });
assert.equal(r.headers.get('referrer-policy'), 'same-origin', 'Referrer-Policy phải là same-origin, nếu không trình duyệt gửi Origin: null và bị chặn đăng nhập');
r = await fetch(`${BASE}/login`, { method: 'POST', headers: { origin: BASE }, body: new URLSearchParams({ username: 'admin', password: 'admin123' }), redirect: 'manual' });
assert.equal(r.status, 302); ok('đăng nhập từ đúng origin (như trình duyệt) vẫn hoạt động');
r = await admin.req('PUT', '/api/admin/settings', { registration_deadline: 'ngay-sai' });
assert.equal(r.status, 400); ok('hạn chót sai định dạng -> 400 (không phải 500)');
r = await pub.req('POST', '/register', { ...person(10), phone: '12345678', channels: 'Website', interests: 'Khác', interest_other: 'x', consent: 'on' }, { form: true });
assert.equal(r.status, 400); assert.match(r.data, /Số điện thoại không hợp lệ/); ok('SĐT không phải số VN bị từ chối');

console.log('Email & QR');
await sleep(4000);
const mails = (await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + p1.email)}`)).json()).messages;
const subjects = mails.map((m) => m.Subject);
assert.ok(subjects.some((s) => /đã nhận thông tin đăng ký/.test(s)), 'thiếu email #1');
const confirm = mails.find((m) => /Xác nhận tham dự/.test(m.Subject));
assert.ok(confirm, 'thiếu email #2');
const detail = await (await fetch(`${MAILPIT}/api/v1/message/${confirm.ID}`)).json();
assert.ok(detail.Inline.some((a) => a.ContentType === 'image/png'), 'email #2 thiếu ảnh QR');
ok('email #1, #2 (kèm QR nhúng) đã gửi');
const html = detail.HTML;
const qrToken = html.match(/\/qr\/([A-Za-z0-9_-]+)/)[1];
r = await pub.req('GET', `/qr/${qrToken}`);
assert.equal(r.status, 200); assert.match(r.data, /data:image\/png/); ok('trang xem lại QR');
r = await staff.req('POST', '/api/checkin/scan', { token: `VSHT:${qrToken}` });
assert.equal(r.data.result, 'ok'); assert.equal(r.data.guest.id, g1.id); ok('quét QR -> check-in');
// Email #6 kèm PDF vài MB, có thể xếp hàng sau email khác -> dò tối đa 20 giây thay vì chờ cố định
let docsMail = [];
for (let i = 0; i < 20 && !docsMail.length; i++) {
  await sleep(1000);
  docsMail = (await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + p1.email + ' subject:"Tài liệu"')}`)).json()).messages;
}
assert.ok(docsMail.length >= 1); ok('email #6 tài liệu sau check-in');

console.log('Thống kê & Excel');
r = await admin.req('GET', '/api/admin/stats');
assert.ok(r.data.checked_in_total >= 4); assert.ok(r.data.channels.find((c) => c.label === 'Facebook').count >= 1); ok('thống kê');
r = await admin.req('GET', '/api/admin/export.xlsx', undefined, { raw: true });
assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /spreadsheetml/); ok('xuất Excel');
r = await admin.req('POST', '/api/admin/reminders/send', {});
assert.ok(r.data.queued >= 0); ok(`xếp hàng nhắc lịch (${r.data.queued})`);
r = await admin.req('GET', '/api/admin/documents');
assert.equal(r.status, 200); ok(`danh sách tài liệu (${r.data.items.map((f) => f.name).join(', ') || 'trống'})`);
r = await admin.req('POST', '/api/admin/documents/resend', {});
assert.equal(r.status, 200); ok(`gửi bù tài liệu (${r.data.queued})`);

console.log('Import khách mời (22/12: kiểm tra trước, báo đủ lỗi, cho phép thiếu email/SĐT)');
const stamp = Date.now();
r = await admin.req('POST', '/api/admin/organizations', { name: `Tổ chức Import ${stamp}`, quota: null });
assert.equal(r.status, 201); const org2 = r.data.organization;
const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Khách mời');
ws.addRow(['Danh xưng (Ông/Bà)', 'Họ và tên', 'Đơn vị công tác', 'Chức vụ', 'Số điện thoại', 'Email', 'Tổ chức mời', 'Ghi chú']);
ws.addRow(['Ông', `Import Đủ ${stamp}`, 'Đơn vị A', 'Chức vụ A', '0905000001', `imp1.${stamp}@example.com`, org2.name, '']); // 2: hợp lệ
ws.addRow(['Bà', `Import Không Email ${stamp}`, 'Đơn vị B', 'Chức vụ B', '', '', '', 'Đối tác']);                       // 3: thiếu email/SĐT, trống tổ chức
ws.addRow(['Ông', `Import Mất Số 0 ${stamp}`, 'Đơn vị C', 'Chức vụ C', 908176270, `imp3.${stamp}@example.com`, '', '']); // 4: SĐT dạng số
ws.addRow(['Ông', `Import Nhiều Lỗi ${stamp}`, 'Đơn vị D', 'Chức vụ D', '', 'khong-phai-email', 'Tổ chức Không Có', '']); // 5: 2 lỗi
ws.addRow(['Bà', `Import Trùng File ${stamp}`, 'Đơn vị E', 'Chức vụ E', '', `IMP1.${stamp}@example.com`, org2.name, '']); // 6: trùng dòng 2
ws.addRow(['Bà', `Import Trùng DB ${stamp}`, 'Đơn vị F', 'Chức vụ F', '', inv.email, org2.name, '']);                     // 7: email đã có
ws.addRow(['', `Import Thiếu Đơn Vị ${stamp}`, '', '', '', '', '', '']);                                  // 8: thiếu danh xưng (đơn vị/chức vụ trống được)
ws.addRow(['Bà', `Import Chỉ Có Tên ${stamp}`, '', '', '', '', '', '']);                                // 9: chỉ danh xưng + tên → hợp lệ
const xlsx = Buffer.from(await wb.xlsx.writeBuffer());
const importForm = (extra) => {
  const f = new FormData();
  f.append('file', new Blob([xlsx]), 'khach-moi.xlsx'); f.append('send_email', 'true');
  for (const [k, v] of Object.entries(extra)) f.append(k, v);
  return f;
};
r = await admin.req('POST', '/api/admin/invited/import', importForm({ dry_run: 'true' }));
assert.equal(r.status, 200); assert.equal(r.data.dry_run, true); assert.equal(r.data.total, 8); assert.equal(r.data.created, 0);
assert.equal(r.data.valid, 1); assert.match(r.data.skipped.find((x) => x.row === 3).error, /Thiếu tổ chức mời/);
ok('kiểm tra file không có tổ chức mặc định: dòng trống tổ chức bị báo lỗi, không tạo khách');
r = await admin.req('POST', '/api/admin/invited/import', importForm({ dry_run: 'true', default_org_id: String(org2.id) }));
assert.equal(r.data.valid, 4); assert.equal(r.data.without_email, 2); assert.equal(r.data.created, 0);
const row = (n) => r.data.skipped.find((x) => x.row === n);
assert.equal(row(5).errors.length, 2); assert.match(row(8).error, /danh xưng/); assert.equal(row(8).errors.length, 1); assert.match(row(5).error, /Email không hợp lệ/); assert.match(row(5).error, /không tồn tại/);
assert.match(row(6).error, /trùng với dòng 2/); assert.match(row(7).error, /đã có trong hệ thống/);
ok('kiểm tra file có tổ chức mặc định: báo đủ lỗi mỗi dòng, email trùng file/hệ thống');
r = await admin.req('GET', `/api/admin/guests?q=${encodeURIComponent(`Import Đủ ${stamp}`)}`);
assert.equal(r.data.items.length, 0); ok('kiểm tra file không tạo khách');
r = await admin.req('POST', '/api/admin/invited/import', importForm({ default_org_id: String(org2.id) }));
assert.equal(r.status, 200); assert.equal(r.data.created, 4); assert.equal(r.data.valid, 4); assert.equal(r.data.skipped.length, 4);
ok('import tạo đúng 4 khách hợp lệ (kể cả khách chỉ có danh xưng + họ tên)');
r = await admin.req('GET', `/api/admin/guests?q=${encodeURIComponent(`Import Mất Số 0 ${stamp}`)}`);
assert.equal(r.data.items[0].phone, '0908176270'); ok('tự thêm số 0 cho SĐT bị Excel đổi thành số');
r = await admin.req('GET', `/api/admin/guests?q=${encodeURIComponent(`Import Không Email ${stamp}`)}`);
const noMail = r.data.items[0];
assert.equal(noMail.email, null); assert.equal(noMail.phone, ''); assert.equal(noMail.inviter_org.id, org2.id); assert.equal(noMail.status, 'approved');
r = await admin.req('GET', `/api/admin/guests/${noMail.id}`);
assert.equal(r.data.emails.length, 0); ok('khách mời không email: tạo được, dùng tổ chức mặc định, không xếp hàng email');
r = await admin.req('POST', `/api/admin/guests/${noMail.id}/resend`, { template: 'invite' });
assert.equal(r.status, 409); assert.equal(r.data.code, 'NO_EMAIL'); ok('gửi lại email cho khách không email bị chặn rõ ràng');
r = await staff.req('POST', `/api/checkin/guests/${noMail.id}`, {});
assert.equal(r.data.result, 'ok'); ok('check-in thủ công khách không email (không lỗi gửi tài liệu)');
r = await admin.req('POST', '/api/admin/invited', { ...person(30), email: '', phone: '', inviter_org_id: org2.id });
assert.equal(r.status, 201); assert.equal(r.data.guest.email, null);
r = await admin.req('PATCH', `/api/admin/guests/${r.data.guest.id}`, { email: `bosung.${stamp}@example.com` });
assert.equal(r.status, 200); assert.equal(r.data.guest.email, `bosung.${stamp}@example.com`);
ok('nhập tay khách mời không email, bổ sung email sau');
r = await admin.req('PATCH', `/api/admin/guests/${g1.id}`, { email: '' });
assert.equal(r.status, 400); ok('khách đăng ký online vẫn bắt buộc email');

console.log(`\nTất cả ${passed} kiểm tra đều đạt.`);
