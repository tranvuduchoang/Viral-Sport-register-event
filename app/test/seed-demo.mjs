// Tạo dữ liệu mẫu cho buổi demo (qua API, giống thao tác thật).
// Chạy trên DB trống: node app/test/seed-demo.mjs
const BASE = process.env.BASE || 'http://localhost:8080';

const HO = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Huỳnh'];
const DEM = ['Văn', 'Thị', 'Minh', 'Thanh', 'Quốc', 'Ngọc', 'Hữu', 'Thu'];
const TEN = ['An', 'Bình', 'Cường', 'Dung', 'Giang', 'Hà', 'Khánh', 'Lan', 'Long', 'Mai', 'Nam', 'Phúc', 'Quân', 'Sơn', 'Tâm', 'Trang', 'Tuấn', 'Vy'];
const DON_VI = [
  ['Trường Đại học Thể dục Thể thao TP.HCM', 'Giảng viên'], ['Trường Đại học Thể dục Thể thao TP.HCM', 'Sinh viên'],
  ['Trường Đại học Sư phạm TDTT TP.HCM', 'Trưởng bộ môn'], ['Liên đoàn Bóng rổ TP.HCM', 'Tổng thư ký'],
  ['Công ty CP SportsTech Việt', 'Giám đốc'], ['Vườn ươm Doanh nghiệp BK-Holdings', 'Chuyên viên'],
  ['Hệ thống Fitness Elite', 'Quản lý'], ['Quỹ đầu tư ABC Ventures', 'Đối tác đầu tư'],
];
const CH = ['Facebook', 'Website', 'Email mời', 'Nhà trường', 'Bạn bè – đồng nghiệp'];
const IN = [
  'Cơ sở lý luận, kinh nghiệm quốc tế và xu thế khởi nghiệp thể thao, kinh tế thể thao số',
  'Thực trạng nhận thức, động lực, năng lực và mức độ sẵn sàng khởi nghiệp của sinh viên',
  'Mô hình khởi nghiệp, vườn ươm, Living Lab và hệ sinh thái Tứ giác',
  'Nhận diện ý tưởng và phân khúc khởi nghiệp thể thao tiềm năng',
  'Giải pháp về vốn mồi, tín chỉ đào tạo, sân bãi và thương mại hóa sản phẩm',
];
const pick = (a, i) => a[i % a.length];
const strip = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

let cookie = '';
async function call(method, path, body, form = false) {
  const headers = { cookie };
  let b;
  if (body) {
    if (form) { b = new URLSearchParams(); for (const [k, v] of Object.entries(body)) [].concat(v).forEach((x) => b.append(k, x)); }
    else { headers['content-type'] = 'application/json'; b = JSON.stringify(body); }
  }
  const r = await fetch(BASE + path, { method, headers, body: b, redirect: 'manual' });
  const sc = r.headers.getSetCookie?.() || [];
  if (sc.length) cookie = sc.map((c) => c.split(';')[0]).join('; ');
  return r.headers.get('content-type')?.includes('json') ? r.json() : r.text();
}

function person(i) {
  const ten = pick(TEN, i * 7 + 3);
  const dem = pick(DEM, i * 3 + 1);
  const ho = pick(HO, i);
  const [org, pos] = pick(DON_VI, i * 5);
  return {
    salutation: dem === 'Thị' || ['Dung', 'Hà', 'Lan', 'Mai', 'Trang', 'Vy'].includes(ten) ? 'Bà' : 'Ông',
    full_name: `${ho} ${dem} ${ten}`, organization: org, position: pos,
    phone: `09${String(10000000 + i * 7919).slice(-8)}`, email: `${strip(ten)}.${strip(ho)}${i}@example.com`,
  };
}

for (let i = 1; i <= 30; i++) {
  await call('POST', '/register', {
    ...person(i), channels: [pick(CH, i), ...(i % 3 ? [] : [pick(CH, i + 2)])],
    interests: [pick(IN, i), ...(i % 2 ? [pick(IN, i + 1)] : [])], consent: 'on',
  }, true);
}
await call('POST', '/login', { username: 'admin', password: 'admin123' }, true);
const list = await call('GET', '/api/admin/guests?type=public&sort=created_at&page_size=100');
const ids = list.items.map((g) => g.id);
await call('POST', '/api/admin/guests/approve', { ids: ids.slice(0, 22) });
await call('POST', '/api/admin/guests/reject', { ids: ids.slice(22, 24), send_email: true });

const orgs = [];
for (const name of ['Trường ĐH Thể dục Thể thao TP.HCM', 'Viral Sport', 'Tổ chức mời thứ ba (chờ xác nhận tên)']) {
  orgs.push((await call('POST', '/api/admin/organizations', { name })).organization);
}
for (let i = 0; i < 9; i++) {
  await call('POST', '/api/admin/invited', { ...person(100 + i), position: pick(['Hiệu trưởng', 'Phó Giám đốc', 'Chủ tịch', 'Trưởng khoa'], i), inviter_org_id: orgs[i % 3].id });
}
// admin cũng có quyền check-in
const approved = (await call('GET', '/api/admin/guests?status=approved&page_size=100&sort=created_at')).items;
for (const g of approved.slice(0, 12)) await call('POST', `/api/checkin/guests/${g.id}`, {});
console.log(`Đã tạo: 30 đăng ký online (22 duyệt, 2 từ chối), 3 tổ chức, 9 khách mời, 12 check-in.`);
