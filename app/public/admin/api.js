const VN_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

export async function api(url, { method = 'GET', body, signal } = {}) {
  const options = { method, credentials: 'same-origin', signal, headers: { Accept: 'application/json' } };
  if (body !== undefined) {
    if (body instanceof FormData) options.body = body;
    else {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
  }
  let response;
  try { response = await fetch(url, options); }
  catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Không thể kết nối máy chủ. Vui lòng kiểm tra mạng rồi thử lại.');
  }
  if (response.status === 401) {
    location.assign(`/login?next=${encodeURIComponent(location.pathname + location.search + location.hash)}`);
    throw new Error('Phiên đăng nhập đã hết hạn.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Yêu cầu thất bại (HTTP ${response.status}).`);
    error.code = data.code;
    error.guest = data.guest;
    error.status = response.status;
    throw error;
  }
  return data;
}

export const adminApi = (path, options) => api(`/api/admin${path}`, options);
export const checkinApi = (path, options) => api(`/api/checkin${path}`, options);
export const typeName = { public: 'Đăng ký online', invited: 'Khách mời BTC', walkin: 'Tại chỗ' };
export const statusName = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối', waitlist: 'Danh sách chờ' };
export const emailName = {
  queued: 'Đang chờ',
  sent: 'Đã gửi',
  failed: 'Gửi lỗi',
  skipped: 'Bỏ qua (lỗi thời)'
};
export function dateTime(value) {
  if (!value) return '—';
  const parts = Object.fromEntries(VN_TIME.formatToParts(new Date(value)).map(({ type, value: part }) => [type, part]));
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}
export function timeOnly(value) { return value ? dateTime(value).slice(-5) : '—'; }
export function number(value) { return new Intl.NumberFormat('vi-VN').format(Number(value) || 0); }
export function el(tag, className = '', content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined && content !== null) node.textContent = String(content);
  return node;
}
export function replace(node, ...children) { node.replaceChildren(...children); return node; }
export function badge(value, labels = statusName) {
  const node = el('span', `badge badge-${String(value || 'unknown').replace(/[^a-z-]/g, '')}`, labels[value] || value || '—');
  return node;
}
export function debounce(fn, delay = 300) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); };
}
export function report(target, error, success = false) {
  target.textContent = typeof error === 'string' ? error : error?.message || 'Có lỗi xảy ra.';
  target.className = `notice ${success ? 'notice-success' : 'notice-error'}`;
  target.hidden = false;
}
export function clearReport(target) { target.hidden = true; target.textContent = ''; }
export function field(form, name) { return form.elements.namedItem(name); }
export function inputValue(form, name) { return field(form, name)?.value.trim() || ''; }

// datetime-local không mang múi giờ; chuyển giờ Việt Nam sang ISO UTC cố định (UTC+07).
export function vnLocalToIso(value) { return value ? new Date(`${value}:00+07:00`).toISOString() : null; }
export function isoToVnLocal(value) {
  if (!value) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date(value));
  const p = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
