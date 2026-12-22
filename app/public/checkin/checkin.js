import { api, checkinApi, el, replace, report, clearReport, debounce, badge, dateTime, timeOnly, typeName, statusName, inputValue, field, number } from '/admin/api.js';

const notice = document.getElementById('page-notice');
const cameraNotice = document.getElementById('camera-notice');
const screen = document.getElementById('result-screen');
let scanner = null, scanning = false, scanBusy = false, activeTab = 'scan';
let lastToken = '', lastTokenAt = 0, resultTimer = null, searchSeq = 0;

async function summary() {
  if (document.hidden) return;
  try {
    const data = await checkinApi('/summary');
    document.getElementById('summary').textContent = `Đã check-in: ${number(data.checked_in_total)} / ${number(data.expected_total)} dự kiến · Tại chỗ: ${number(data.walkin_total)}`;
  } catch (error) { report(notice, error); }
}
function feedback(kind) {
  try { navigator.vibrate?.(kind === 'ok' ? 90 : [90, 50, 90]); } catch (_) { /* Thiết bị không hỗ trợ rung. */ }
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    const context = new Audio(); const oscillator = context.createOscillator(); const gain = context.createGain();
    oscillator.type = 'sine'; oscillator.frequency.value = kind === 'ok' ? 880 : 440;
    oscillator.connect(gain); gain.connect(context.destination);
    gain.gain.setValueAtTime(0.06, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.15);
    oscillator.start(); oscillator.stop(context.currentTime + 0.16);
    oscillator.onended = () => context.close();
  } catch (_) { /* Trình duyệt có thể chặn âm thanh. */ }
}
function button(label, handler, cls = 'light') {
  const item = el('button', cls, label); item.type = 'button'; item.addEventListener('click', handler); return item;
}
function showResult(result, guest = null, detail = '') {
  clearTimeout(resultTimer);
  if (scanning && activeTab === 'scan') { try { scanner.pause(true); } catch (_) { /* Đã dừng. */ } }
  const known = ['ok', 'already', 'not_approved', 'not_found'];
  const kind = known.includes(result) ? result : 'error';
  screen.className = `result-screen ${kind === 'not_approved' ? 'not-approved' : kind === 'not_found' ? 'not-found' : kind}`;
  const titles = { ok: 'CHECK-IN THÀNH CÔNG', already: 'ĐÃ CHECK-IN', not_approved: 'CHƯA ĐƯỢC DUYỆT', not_found: 'KHÔNG TÌM THẤY MÃ', error: 'CÓ LỖI XẢY RA' };
  document.getElementById('result-symbol').textContent = { ok: '✓', already: '!', not_approved: '!', not_found: '?', error: '!' }[kind];
  document.getElementById('result-title').textContent = titles[kind];
  document.getElementById('result-name').textContent = guest ? `${guest.salutation || ''} ${guest.full_name || ''}`.trim() : '';
  document.getElementById('result-organization').textContent = guest?.organization || '';
  const type = document.getElementById('result-type'); type.textContent = guest ? typeName[guest.type] || guest.type : '';
  type.className = guest?.type === 'invited' ? 'result-highlight' : '';
  document.getElementById('result-code').textContent = guest?.code ? `Mã: ${guest.code}` : '';
  const extra = result === 'already' ? `Đã check-in lúc ${timeOnly(guest?.checked_in_at)}`
    : result === 'not_approved' ? `Trạng thái: ${statusName[guest?.status] || guest?.status || 'Chưa rõ'}`
    : result === 'not_found' ? 'Thử tìm kiếm thủ công bằng tên, SĐT hoặc email.' : detail;
  document.getElementById('result-detail').textContent = extra;
  const actions = document.getElementById('result-actions'); replace(actions);
  if (result === 'not_approved' && guest?.id) actions.append(button('Check-in như khách tại chỗ', () => manualCheckin(guest, true), 'danger wide'));
  if (result === 'not_found') actions.append(button('Mở tìm kiếm thủ công', () => { closeResult(); setTab('search'); document.getElementById('search-input').focus(); }, 'light wide'));
  screen.hidden = false; document.body.style.overflow = 'hidden';
  document.getElementById('scan-again').textContent = activeTab === 'scan' ? 'Quét tiếp' : 'Tiếp tục';
  document.getElementById('scan-again').focus(); feedback(kind);
  if (result === 'ok') resultTimer = setTimeout(closeResult, 4000);
  summary();
}
function closeResult() {
  clearTimeout(resultTimer); screen.hidden = true; document.body.style.overflow = '';
  scanBusy = false;
  if (activeTab === 'scan' && scanning) { try { scanner.resume(); } catch (_) { startCamera(); } }
}
document.getElementById('scan-again').addEventListener('click', closeResult);

async function onScan(token) {
  const now = Date.now(); if (scanBusy || (token === lastToken && now - lastTokenAt < 3000)) return;
  lastToken = token; lastTokenAt = now; scanBusy = true;
  try { scanner.pause(true); } catch (_) { /* Quá trình quét đã tạm dừng. */ }
  try {
    const response = await checkinApi('/scan', { method: 'POST', body: { token } });
    showResult(response.result, response.guest);
  } catch (error) { showResult('error', null, error.message); }
}
async function startCamera() {
  if (scanning || activeTab !== 'scan') return;
  if (!window.isSecureContext) return report(cameraNotice, 'Camera cần kết nối HTTPS (hoặc localhost). Hãy dùng tab Tìm kiếm để check-in thủ công.');
  if (!navigator.mediaDevices?.getUserMedia || !window.Html5Qrcode) return report(cameraNotice, 'Thiết bị hoặc trình duyệt chưa hỗ trợ quét QR. Hãy dùng tab Tìm kiếm.');
  const start = document.getElementById('start-camera'); start.disabled = true;
  try {
    scanner ||= new window.Html5Qrcode('qr-reader');
    await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: (w, h) => { const size = Math.min(260, Math.floor(Math.min(w, h) * .8)); return { width: size, height: size }; } }, onScan);
    scanning = true; start.hidden = true; clearReport(cameraNotice);
    if (activeTab !== 'scan') await stopCamera();
  } catch (error) {
    const denied = /NotAllowed|Permission|denied/i.test(String(error));
    report(cameraNotice, denied ? 'Chưa được cấp quyền camera. Hãy cho phép camera trong trình duyệt hoặc dùng tab Tìm kiếm.' : 'Không mở được camera. Kiểm tra quyền truy cập, HTTPS và camera đang dùng ở ứng dụng khác; hoặc dùng tab Tìm kiếm.');
  } finally { start.disabled = false; }
}
async function stopCamera() {
  if (!scanner || !scanning) return;
  scanning = false;
  try { await scanner.stop(); } catch (_) { /* Thiết bị đã đóng camera. */ }
  document.getElementById('start-camera').hidden = false;
}
document.getElementById('start-camera').addEventListener('click', startCamera);
async function setTab(name) {
  if (activeTab === 'scan' && name !== 'scan') await stopCamera();
  activeTab = name;
  for (const key of ['scan', 'search', 'walkin']) {
    document.getElementById(`tab-${key}`).setAttribute('aria-selected', String(key === name));
    document.getElementById(`panel-${key}`).hidden = key !== name;
  }
  if (name === 'scan') startCamera();
}
for (const key of ['scan', 'search', 'walkin']) document.getElementById(`tab-${key}`).addEventListener('click', () => setTab(key));

function maskPhone(phone) {
  const value = String(phone || '');
  if (!value) return '—';
  return value.length >= 7 ? `${value.slice(0, 3)}****${value.slice(-3)}` : 'SĐT đã ẩn';
}
async function manualCheckin(guest, force = false) {
  if (force && !confirm(`Chuyển ${guest.full_name} thành khách tại chỗ và check-in?`)) return;
  try {
    const data = await checkinApi(`/guests/${guest.id}`, { method: 'POST', body: { force: force === true } });
    showResult(data.result, data.guest);
    if (activeTab === 'search') runSearch();
  } catch (error) { showResult('error', guest, error.message); }
}
function renderSearch(items) {
  const target = document.getElementById('search-results');
  if (!items.length) return replace(target, el('p', 'empty', 'Không tìm thấy khách phù hợp.'));
  replace(target, ...items.map(g => {
    const card = el('article', 'search-card');
    card.append(el('strong', '', `${g.salutation || ''} ${g.full_name || ''}`.trim()), el('p', '', `${g.organization || '—'} · ${maskPhone(g.phone)} · ${g.code || '—'}`));
    const badges = el('div', 'actions'); badges.append(badge(g.type, typeName), badge(g.status),
      el('span', '', g.checked_in_at ? `Đã check-in ${dateTime(g.checked_in_at)}` : 'Chưa check-in'));
    card.append(badges);
    if (!g.checked_in_at) {
      const actions = el('div', 'actions');
      if (g.status === 'approved') actions.append(button('Check-in', () => manualCheckin(g), 'success'));
      else actions.append(button('Check-in như khách tại chỗ', () => manualCheckin(g, true), 'danger'));
      card.append(actions);
    }
    return card;
  }));
}
async function runSearch() {
  const q = document.getElementById('search-input').value.trim(); const target = document.getElementById('search-results');
  const sequence = ++searchSeq;
  if (q.length < 2) return replace(target, el('p', 'empty', 'Nhập ít nhất 2 ký tự để tìm.'));
  try { const data = await checkinApi(`/search?q=${encodeURIComponent(q)}`); if (sequence === searchSeq) renderSearch(data.items || []); }
  catch (error) { if (sequence === searchSeq) report(notice, error); }
}
document.getElementById('search-input').addEventListener('input', debounce(runSearch));

async function loadOptions() {
  try {
    const data = await api('/api/options');
    const sal = field(document.getElementById('walkin-form'), 'salutation');
    for (const value of data.salutations || []) { const option = el('option', '', value); option.value = value; sal.append(option); }
    for (const [key, values] of [['channel', data.channels || []], ['interest', data.interests || []]]) {
      const target = document.getElementById(`${key}-options`);
      for (const value of values) {
        const label = el('label', 'check'); const box = el('input'); box.type = 'checkbox'; box.name = key; box.value = value;
        label.append(box, document.createTextNode(value)); target.append(label);
      }
    }
    syncOtherRequirements();
  } catch (error) { report(notice, error); }
}
function syncOtherRequirements() {
  const form = document.getElementById('walkin-form');
  for (const [key, other] of [['channel', 'channel_other'], ['interest', 'interest_other']]) {
    const selectedOther = [...form.querySelectorAll(`input[name="${key}"]:checked`)].some(box => box.value === 'Khác');
    field(form, other).required = selectedOther;
  }
}
document.getElementById('walkin-form').addEventListener('change', syncOtherRequirements);
document.getElementById('walkin-form').addEventListener('submit', async event => {
  event.preventDefault(); const form = event.currentTarget; const submit = document.getElementById('submit-walkin');
  // Kênh & nội dung quan tâm là tuỳ chọn ở quầy để nhân viên nhập nhanh (API không bắt buộc).
  if (!field(form, 'consent').checked) return report(notice, 'Khách cần đồng ý xử lý dữ liệu cá nhân trước khi đăng ký.');
  if (submit.disabled) return; submit.disabled = true;
  const body = Object.fromEntries(['salutation', 'full_name', 'organization', 'position', 'phone', 'email', 'channel_other', 'interest_other'].map(key => [key, inputValue(form, key)]));
  body.channels = [...form.querySelectorAll('input[name="channel"]:checked')].map(x => x.value);
  body.interests = [...form.querySelectorAll('input[name="interest"]:checked')].map(x => x.value);
  body.consent = true;
  try {
    const response = await checkinApi('/walkin', { method: 'POST', body });
    form.reset(); showResult(response.result, response.guest);
  } catch (error) {
    if (error.status === 409 && error.code === 'EMAIL_EXISTS' && error.guest) {
      const guest = error.guest;
      showResult(guest.checked_in_at ? 'already' : guest.status === 'approved' ? 'error' : 'not_approved', guest,
        'Email đã có trong hệ thống. Hãy check-in hồ sơ hiện có.');
      if (!guest.checked_in_at && guest.status === 'approved') {
        document.getElementById('result-title').textContent = 'EMAIL ĐÃ TỒN TẠI';
        document.getElementById('result-actions').append(button('Check-in khách này', () => manualCheckin(guest), 'success wide'));
      } else if (!guest.checked_in_at) {
        document.getElementById('result-detail').textContent += ' · Email đã có trong hệ thống.';
      }
    } else report(notice, error);
  } finally { submit.disabled = false; }
});

try {
  const me = await api('/api/me');
  document.getElementById('staff-name').textContent = me.display_name || me.username;
  document.getElementById('admin-link').hidden = me.role !== 'admin';
  if (!['admin', 'checkin'].includes(me.role)) throw new Error('Tài khoản không có quyền check-in.');
  await Promise.all([summary(), loadOptions()]);
  setInterval(summary, 15000); document.addEventListener('visibilitychange', summary);
  startCamera();
} catch (error) { report(notice, error); }
