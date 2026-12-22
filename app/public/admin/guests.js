import { adminApi, el, replace, report, clearReport, badge, debounce, dateTime, number, typeName, statusName, emailName, inputValue, field } from './api.js';
import { initAdmin, busy } from './ui.js';

const notice = document.getElementById('page-notice');
const form = document.getElementById('filters');
const dialog = document.getElementById('guest-dialog');
const detail = document.getElementById('guest-detail');
const detailNotice = document.getElementById('detail-notice');
const allowedSort = new Set(['created_at', '-created_at', 'full_name', 'checked_in_at']);
const state = { page: 1, total: 0, items: [], selected: new Set(), request: 0 };

function filters() {
  const p = new URLSearchParams();
  for (const key of ['type', 'status', 'org_id', 'checked_in', 'q', 'sort']) {
    const value = inputValue(form, key);
    if (value && !(key === 'sort' && value === '-created_at')) p.set(key, value);
  }
  p.set('page', String(state.page)); p.set('page_size', '50'); return p;
}
function syncUrl() {
  const p = filters(); p.delete('page_size');
  if (state.page === 1) p.delete('page');
  history.replaceState(null, '', `${location.pathname}${p.size ? `?${p}` : ''}`);
  const exportParams = filters(); exportParams.delete('page'); exportParams.delete('page_size');
  document.getElementById('export').href = `/api/admin/export.xlsx${exportParams.size ? `?${exportParams}` : ''}`;
}
function setSelected(id, checked) {
  if (checked) state.selected.add(id); else state.selected.delete(id);
  document.querySelectorAll(`[data-select-id="${id}"]`).forEach(box => { box.checked = checked; });
  document.getElementById('selected-count').textContent = `${state.selected.size} khách được chọn`;
  const all = document.getElementById('select-all');
  all.checked = !!state.items.length && state.items.every(item => state.selected.has(item.id));
}
function checkbox(guest) {
  const box = el('input'); box.type = 'checkbox'; box.dataset.selectId = String(guest.id);
  box.setAttribute('aria-label', `Chọn ${guest.full_name}`); box.checked = state.selected.has(guest.id);
  box.addEventListener('change', () => setSelected(guest.id, box.checked)); return box;
}
function openButton(guest) {
  const button = el('button', 'light', `${guest.salutation} ${guest.full_name}`);
  button.type = 'button'; button.addEventListener('click', () => openGuest(guest.id)); return button;
}
function renderList() {
  const rows = document.getElementById('guest-rows'); const cards = document.getElementById('guest-cards');
  if (!state.items.length) {
    replace(rows); replace(cards, el('p', 'empty', 'Không có khách phù hợp.'));
  } else {
    replace(rows, ...state.items.map(g => {
      const tr = el('tr'); const selection = el('td'); selection.append(checkbox(g));
      tr.addEventListener('click', event => {
        if (event.target.closest('input[type="checkbox"], button')) return;
        openGuest(g.id);
      });
      const name = el('td'); name.append(openButton(g));
      tr.append(selection, el('td', '', g.code), name, el('td', '', g.organization || '—'), el('td', '', g.position || '—'), el('td', '', g.phone || '—'), el('td', '', g.email || '—'));
      const type = el('td'); type.append(badge(g.type, typeName)); const status = el('td'); status.append(badge(g.status));
      tr.append(type, status, el('td', '', dateTime(g.checked_in_at))); return tr;
    }));
    replace(cards, ...state.items.map(g => {
      const card = el('div', 'guest-card'); const head = el('div', 'actions'); head.append(checkbox(g), openButton(g));
      card.addEventListener('click', event => {
        if (event.target.closest('input[type="checkbox"], button')) return;
        openGuest(g.id);
      });
      const tags = el('div', 'guest-card-meta'); tags.append(badge(g.type, typeName), badge(g.status));
      card.append(head, el('small', '', `${g.code} · ${g.organization || 'Chưa có đơn vị'}`), tags,
        el('div', '', `${g.phone || '—'} · ${g.email || '—'}`), el('small', '', `Check-in: ${dateTime(g.checked_in_at)}`)); return card;
    }));
  }
  const pages = Math.max(1, Math.ceil(state.total / 50));
  document.getElementById('page-info').textContent = `Trang ${state.page}/${pages} · ${number(state.total)} khách`;
  document.getElementById('prev').disabled = state.page <= 1;
  document.getElementById('next').disabled = state.page >= pages;
  document.getElementById('selected-count').textContent = `${state.selected.size} khách được chọn`;
  const all = document.getElementById('select-all'); all.checked = false; all.disabled = !state.items.length;
}
async function load() {
  syncUrl(); const request = ++state.request;
  try {
    const data = await adminApi(`/guests?${filters()}`);
    if (request !== state.request) return;
    state.items = data.items || []; state.total = Number(data.total) || 0;
    if (data.page) state.page = Number(data.page);
    state.selected.clear(); renderList(); clearReport(notice);
  } catch (error) { if (request === state.request) report(notice, error); }
}
function detailField(label, value) {
  const wrapper = el('div'); wrapper.append(el('dt', '', label), el('dd', '', value || '—')); return wrapper;
}
function addInput(grid, label, name, value, kind = 'text', required = false) {
  const wrap = el('label', '', label); const input = el('input'); input.name = name; input.type = kind; input.value = value || '';
  input.required = required;
  wrap.append(input); grid.append(wrap);
}
function renderDetail(data) {
  const g = data.guest; detail.dataset.id = String(g.id);
  document.getElementById('guest-title').textContent = `${g.salutation} ${g.full_name} · ${g.code}`;
  const info = el('dl', 'detail-list');
  for (const [label, value] of [
    ['Số điện thoại', g.phone], ['Email', g.email],
    ['Loại', typeName[g.type]], ['Trạng thái', statusName[g.status]], ['Tổ chức mời', g.inviter_org?.name],
    ['Kênh biết đến', (g.channels || []).join(', ')], ['Kênh khác', g.channel_other],
    ['Nội dung quan tâm', (g.interests || []).join(', ')], ['Nội dung khác', g.interest_other],
    ['Tạo lúc', dateTime(g.created_at)], ['Duyệt lúc', dateTime(g.approved_at)],
    ['Từ chối lúc', dateTime(g.rejected_at)], ['Check-in lúc', dateTime(g.checked_in_at)],
    ['Cách check-in', g.checkin_method], ['Nhân viên check-in', g.checked_in_by],
    ['Đã nhắc lịch lúc', dateTime(g.reminder_sent_at)]
  ]) info.append(detailField(label, value));
  const edit = el('form', 'section-spacer'); edit.id = 'edit-guest'; edit.append(el('h3', '', 'Sửa thông tin'));
  const grid = el('div', 'field-grid');
  const sal = el('label', '', 'Danh xưng'); const salSelect = el('select'); salSelect.name = 'salutation';
  for (const value of ['Ông', 'Bà']) { const opt = el('option', '', value); opt.value = value; salSelect.append(opt); }
  salSelect.value = g.salutation; sal.append(salSelect); grid.append(sal);
  for (const [label, name, kind] of [
    ['Họ và tên', 'full_name'], ['Đơn vị', 'organization'], ['Chức vụ', 'position'],
    ['Số điện thoại', 'phone', 'tel'], ['Email', 'email', 'email']
  ]) addInput(grid, label, name, g[name], kind, kind === 'email' && g.type !== 'invited');
  if (g.type === 'invited') {
    const org = el('label', '', 'Tổ chức mời'); const select = el('select'); select.name = 'inviter_org_id';
    for (const item of window.guestOrganizations || []) { const opt = el('option', '', item.name); opt.value = item.id; select.append(opt); }
    select.value = String(g.inviter_org?.id || ''); org.append(select); grid.append(org);
  }
  const noteLabel = el('label', '', 'Ghi chú nội bộ'); const note = el('textarea'); note.name = 'note'; note.rows = 3; note.value = g.note || ''; noteLabel.append(note);
  edit.append(grid, noteLabel); const save = el('button', 'section-spacer', 'Lưu thay đổi'); save.type = 'submit'; edit.append(save);
  edit.addEventListener('submit', event => { event.preventDefault(); busy(save, async () => {
    try {
      const body = Object.fromEntries(['salutation', 'full_name', 'organization', 'position', 'phone', 'email', 'note'].map(key => [key, inputValue(edit, key)]));
      if (g.type === 'invited' && inputValue(edit, 'inviter_org_id')) body.inviter_org_id = Number(inputValue(edit, 'inviter_org_id'));
      const saved = await adminApi(`/guests/${g.id}`, { method: 'PATCH', body });
      report(detailNotice, 'Đã lưu thông tin khách.', true); renderDetail({ ...data, guest: saved.guest }); await load();
    } catch (error) { report(detailNotice, error); }
  }); });
  const actions = el('div', 'actions section-spacer');
  const template = el('select'); template.setAttribute('aria-label', 'Mẫu email gửi lại'); template.style.maxWidth = '220px';
  for (const [value, name] of [['confirm', 'Xác nhận kèm QR'], ['invite', 'Thư mời'], ['received', 'Đã nhận đăng ký'], ['reminder', 'Nhắc lịch'], ['docs', 'Tài liệu']]) {
    const opt = el('option', '', name); opt.value = value; template.append(opt);
  }
  const resend = el('button', 'secondary', 'Gửi lại email'); resend.type = 'button';
  resend.disabled = !g.email;
  resend.addEventListener('click', () => busy(resend, async () => {
    if (!g.email) return;
    if (!confirm(`Gửi email ${template.selectedOptions[0].textContent} cho ${g.email}?`)) return;
    try { await adminApi(`/guests/${g.id}/resend`, { method: 'POST', body: { template: template.value } }); report(detailNotice, 'Đã yêu cầu gửi lại email.', true); }
    catch (error) { report(detailNotice, error); }
  })); actions.append(template, resend);
  if (!g.email) actions.append(el('small', 'muted', 'Khách chưa có email'));
  if (g.checked_in_at) {
    const undo = el('button', 'secondary', 'Huỷ check-in'); undo.type = 'button';
    undo.addEventListener('click', () => busy(undo, async () => {
      if (!confirm(`Huỷ check-in của ${g.full_name}?`)) return;
      try { const result = await adminApi(`/guests/${g.id}/undo-checkin`, { method: 'POST' }); renderDetail({ ...data, guest: result.guest }); report(detailNotice, 'Đã huỷ check-in.', true); await load(); }
      catch (error) { report(detailNotice, error); }
    })); actions.append(undo);
  }
  const emailHeading = el('h3', 'section-spacer', 'Lịch sử email'); const emailList = el('div');
  if (!data.emails?.length) emailList.append(el('p', 'empty', 'Chưa có email.'));
  else for (const email of data.emails) {
    const reason = email.last_error ? ` · ${email.status === 'skipped' ? 'Lý do' : 'Lỗi'}: ${email.last_error}` : '';
    const summary = `${email.template} · ${emailName[email.status] || email.status} · ` +
      `${dateTime(email.created_at)} · ${email.to_email || '—'}${reason}`;
    emailList.append(el('div', 'guest-card', summary));
  }
  const danger = el('div', 'danger-zone'); const del = el('button', 'danger', 'Xoá khách'); del.type = 'button';
  del.addEventListener('click', () => busy(del, async () => {
    if (!confirm(`Xoá khách ${g.full_name} (${g.code})?`)) return;
    if (!confirm('Xác nhận lần 2: thao tác này xoá vĩnh viễn thông tin khách.')) return;
    try { await adminApi(`/guests/${g.id}`, { method: 'DELETE' }); dialog.close(); report(notice, 'Đã xoá khách.', true); await load(); }
    catch (error) { report(detailNotice, error); }
  })); danger.append(del);
  replace(detail, info, edit, actions, emailHeading, emailList, danger);
}
async function openGuest(id) {
  clearReport(detailNotice); replace(detail, el('p', 'empty', 'Đang tải…')); dialog.showModal();
  try { renderDetail(await adminApi(`/guests/${id}`)); }
  catch (error) { report(detailNotice, error); }
}
async function batch(action) {
  if (!state.selected.size) return report(notice, 'Hãy chọn ít nhất một khách.');
  const ids = [...state.selected]; let send_email = true;
  if (action === 'reject') send_email = confirm('Gửi email từ chối cho các khách được chọn? Chọn Huỷ để từ chối mà không gửi email.');
  if (!confirm(`${action === 'approve' ? 'Duyệt' : 'Từ chối'} ${ids.length} khách đã chọn?`)) return;
  const target = document.getElementById('batch-results');
  try {
    const response = await adminApi(`/guests/${action}`, { method: 'POST', body: action === 'reject' ? { ids, send_email } : { ids } });
    const list = el('ul', 'results-list');
    for (const result of response.results || []) {
      const name = state.items.find(g => g.id === result.id)?.full_name || `Mã ID ${result.id}`;
      list.append(el('li', '', `${name}: ${result.ok ? 'Thành công' : result.error || 'Không thực hiện được'}`));
    }
    replace(target, list); target.hidden = false; target.className = 'notice'; await load();
  } catch (error) { report(target, error); }
}
document.getElementById('close-dialog').addEventListener('click', () => dialog.close());
document.getElementById('select-all').addEventListener('change', event => state.items.forEach(g => setSelected(g.id, event.target.checked)));
document.getElementById('approve').addEventListener('click', event => busy(event.currentTarget, () => batch('approve')));
document.getElementById('reject').addEventListener('click', event => busy(event.currentTarget, () => batch('reject')));
document.getElementById('prev').addEventListener('click', () => { state.page--; load(); });
document.getElementById('next').addEventListener('click', () => { state.page++; load(); });
form.addEventListener('submit', event => event.preventDefault());
form.addEventListener('change', () => { state.page = 1; load(); });
form.elements.q.addEventListener('input', debounce(() => { state.page = 1; load(); }));
const p = new URLSearchParams(location.search);
for (const key of ['type', 'status', 'org_id', 'checked_in', 'q']) if (field(form, key) && p.has(key)) field(form, key).value = p.get(key);
if (allowedSort.has(p.get('sort'))) field(form, 'sort').value = p.get('sort');
state.page = Math.max(1, Number.parseInt(p.get('page'), 10) || 1);
if (await initAdmin('guests')) {
  try {
    const orgs = await adminApi('/organizations'); window.guestOrganizations = orgs.items || [];
    const select = field(form, 'org_id');
    for (const org of window.guestOrganizations) { const option = el('option', '', org.name); option.value = org.id; select.append(option); }
    select.value = p.get('org_id') || '';
  } catch (error) { report(notice, error); }
  await load();
}
