import { adminApi, el, replace, report, clearReport, badge, emailName, dateTime, number, isoToVnLocal, vnLocalToIso, inputValue, field } from './api.js';
import { initAdmin, busy } from './ui.js';

const notice = document.getElementById('page-notice');
const settingsForm = document.getElementById('settings-form');
const userForm = document.getElementById('user-form');
let emailPage = 1, emailTotal = 0, emailPageSize = null, emailRequest = 0;

async function loadSettings() {
  const data = await adminApi('/settings');
  for (const key of ['max_public', 'max_invited', 'max_public_total', 'docs_url', 'hotline']) field(settingsForm, key).value = data[key] ?? '';
  field(settingsForm, 'registration_deadline').value = isoToVnLocal(data.registration_deadline);
  for (const key of ['registration_open', 'walkin_open', 'send_reject_email']) field(settingsForm, key).checked = !!data[key];
}
settingsForm.addEventListener('submit', event => { event.preventDefault(); busy(settingsForm.querySelector('button'), async () => {
  try {
    const body = Object.fromEntries(['max_public', 'max_invited', 'max_public_total'].map(k => [k, Number(inputValue(settingsForm, k))]));
    body.registration_deadline = vnLocalToIso(inputValue(settingsForm, 'registration_deadline'));
    body.docs_url = inputValue(settingsForm, 'docs_url'); body.hotline = inputValue(settingsForm, 'hotline');
    for (const key of ['registration_open', 'walkin_open', 'send_reject_email']) body[key] = field(settingsForm, key).checked;
    await adminApi('/settings', { method: 'PUT', body }); report(notice, 'Đã lưu cấu hình.', true); await loadSettings();
  } catch (error) { report(notice, error); }
}); });

const documentForm = document.getElementById('document-form');
const documentFile = document.getElementById('document-file');
const documentUpload = document.getElementById('document-upload');
const documentResend = document.getElementById('document-resend');
const documentNotice = document.getElementById('document-notice');
const documentList = document.getElementById('document-list');
const mib = 1024 * 1024;
const mbFormat = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const limitFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
let documentData = null;
let documentPending = false;
let documentUploading = false;

function setDocumentBusy(pending) {
  documentPending = pending;
  const disabled = pending || documentData === null;
  documentFile.disabled = disabled;
  documentUpload.disabled = disabled;
  documentResend.disabled = disabled;
  documentUpload.textContent = documentUploading ? 'Đang tải lên…' : 'Tải lên';
  for (const button of documentList.querySelectorAll('button')) button.disabled = disabled;
}

function renderDocuments(data) {
  documentData = data;
  documentFile.accept = (data.allowed_ext || []).join(',');
  document.getElementById('document-total').textContent =
    `Tổng dung lượng: ${mbFormat.format(Number(data.total_size) / mib)} / ${mbFormat.format(Number(data.max_total_size) / mib)} MB`;

  const warning = document.getElementById('document-warning');
  warning.hidden = data.within_limit !== false;
  warning.textContent = warning.hidden ? '' :
    `Tổng dung lượng vượt ${limitFormat.format(Number(data.max_total_size) / mib)} MB — email sẽ chỉ gửi link tải, không đính kèm.`;

  if (!data.items?.length) {
    replace(documentList, el('p', 'empty', 'Chưa có tài liệu.'));
  } else {
    replace(documentList, ...data.items.map(item => {
      const row = el('div', 'document-row');
      const details = el('div');
      details.append(
        el('div', 'document-row-name', item.name),
        el('div', 'document-row-meta', `${mbFormat.format(Number(item.size) / mib)} MB · Cập nhật ${dateTime(item.updated_at)}`)
      );
      const remove = el('button', 'danger', 'Xoá');
      remove.type = 'button';
      remove.setAttribute('aria-label', `Xoá tài liệu ${item.name}`);
      remove.addEventListener('click', () => deleteDocument(item.name));
      row.append(details, remove);
      return row;
    }));
  }
  setDocumentBusy(documentPending);
}

async function loadDocuments() {
  try {
    renderDocuments(await adminApi('/documents'));
    clearReport(documentNotice);
  } catch (error) {
    document.getElementById('document-total').textContent = 'Không tải được danh sách tài liệu.';
    report(documentNotice, error);
  }
}

async function deleteDocument(name) {
  if (documentPending || !confirm(`Xoá tài liệu "${name}"?`)) return;
  setDocumentBusy(true);
  try {
    renderDocuments(await adminApi(`/documents/${encodeURIComponent(name)}`, { method: 'DELETE' }));
    report(documentNotice, `Đã xoá tài liệu "${name}".`, true);
  } catch (error) {
    report(documentNotice, error);
  } finally {
    setDocumentBusy(false);
  }
}

documentForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (documentPending) return;
  const file = documentFile.files?.[0];
  if (!file) return;
  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if (!documentData?.allowed_ext?.includes(extension)) {
    report(documentNotice, `Chỉ nhận file ${documentData?.allowed_ext?.join(', ') || 'đúng định dạng cho phép'}.`);
    return;
  }
  if (file.size > 200 * mib) {
    report(documentNotice, 'File tải lên không được vượt 200 MB.');
    return;
  }

  documentUploading = true;
  setDocumentBusy(true);
  try {
    const latest = await adminApi('/documents');
    renderDocuments(latest);
    const normalizedName = file.name.normalize('NFC');
    if (latest.items.some(item => item.name === normalizedName) &&
        !confirm(`Tài liệu "${normalizedName}" đã có. Tải lên sẽ ghi đè file này. Tiếp tục?`)) return;

    const body = new FormData();
    body.append('file', file, file.name);
    renderDocuments(await adminApi('/documents', { method: 'POST', body }));
    documentForm.reset();
    report(documentNotice, `Đã tải lên tài liệu "${normalizedName}".`, true);
  } catch (error) {
    report(documentNotice, error);
  } finally {
    documentUploading = false;
    setDocumentBusy(false);
  }
});

documentResend.addEventListener('click', async () => {
  if (documentPending || !confirm('Gửi bù tài liệu cho khách đã check-in nhưng chưa nhận được email tài liệu?')) return;
  setDocumentBusy(true);
  try {
    const result = await adminApi('/documents/resend', { method: 'POST' });
    report(documentNotice, `Đã xếp hàng ${number(result.queued)} email tài liệu.`, true);
  } catch (error) {
    report(documentNotice, error);
  } finally {
    setDocumentBusy(false);
  }
});

async function loadUsers() {
  const data = await adminApi('/users'); const target = document.getElementById('user-list');
  if (!data.items?.length) return replace(target, el('p', 'empty', 'Chưa có tài khoản.'));
  const table = el('table'), head = el('thead'), tr = el('tr'), body = el('tbody');
  ['Tài khoản', 'Vai trò', 'Thao tác'].forEach(x => tr.append(el('th', '', x))); head.append(tr);
  for (const user of data.items) {
    const row = el('tr'); row.append(el('td', '', `${user.display_name} (${user.username})`), el('td', '', user.role === 'admin' ? 'Quản trị viên' : 'Nhân viên check-in'));
    const actions = el('td');
    const edit = el('button', 'secondary', 'Sửa'); edit.type = 'button';
    edit.addEventListener('click', () => editUser(user));
    const del = el('button', 'danger', 'Xoá'); del.type = 'button';
    del.addEventListener('click', () => busy(del, async () => {
      if (!confirm(`Xoá tài khoản ${user.username}?`)) return;
      try { await adminApi(`/users/${user.id}`, { method: 'DELETE' }); report(notice, 'Đã xoá tài khoản.', true); await loadUsers(); }
      catch (error) { report(notice, error); }
    }));
    actions.append(edit, del); row.append(actions); body.append(row);
  }
  table.append(head, body); replace(target, table);
}
function editUser(user) {
  const dialog = el('dialog', 'modal');
  const header = el('div', 'modal-header'); header.append(el('h2', '', `Sửa tài khoản ${user.username}`));
  const close = el('button', 'modal-close', '✕'); close.type = 'button'; close.setAttribute('aria-label', 'Đóng');
  close.addEventListener('click', () => dialog.close()); header.append(close);
  const form = el('form', 'modal-body field-grid');
  const dialogNotice = el('div', 'notice'); dialogNotice.hidden = true; dialogNotice.setAttribute('role', 'alert');
  const nameLabel = el('label', '', 'Tên hiển thị'); const name = el('input'); name.name = 'display_name'; name.required = true; name.value = user.display_name; nameLabel.append(name);
  const roleLabel = el('label', '', 'Vai trò'); const role = el('select'); role.name = 'role';
  for (const [value, label] of [['checkin', 'Nhân viên check-in'], ['admin', 'Quản trị viên']]) {
    const option = el('option', '', label); option.value = value; role.append(option);
  }
  role.value = user.role; roleLabel.append(role);
  const passwordLabel = el('label', '', 'Mật khẩu mới (để trống nếu giữ nguyên)');
  const password = el('input'); password.name = 'password'; password.type = 'password'; password.minLength = 8; password.autocomplete = 'new-password'; passwordLabel.append(password);
  const save = el('button', '', 'Lưu tài khoản'); save.type = 'submit';
  form.append(dialogNotice, nameLabel, roleLabel, passwordLabel, save);
  form.addEventListener('submit', event => { event.preventDefault(); busy(save, async () => {
    const body = { display_name: name.value.trim(), role: role.value };
    if (password.value) body.password = password.value;
    try { await adminApi(`/users/${user.id}`, { method: 'PATCH', body }); dialog.close(); report(notice, 'Đã cập nhật tài khoản.', true); await loadUsers(); }
    catch (error) { report(dialogNotice, error); }
  }); });
  dialog.addEventListener('close', () => dialog.remove());
  dialog.append(header, form); document.body.append(dialog); dialog.showModal(); name.focus();
}
userForm.addEventListener('submit', event => { event.preventDefault(); busy(userForm.querySelector('button'), async () => {
  const body = Object.fromEntries(['username', 'display_name', 'role'].map(k => [k, inputValue(userForm, k)]));
  body.password = field(userForm, 'password').value;
  try { await adminApi('/users', { method: 'POST', body }); report(notice, 'Đã thêm tài khoản.', true); userForm.reset(); await loadUsers(); }
  catch (error) { report(notice, error); }
}); });

async function loadEmails() {
  const status = document.getElementById('email-status').value;
  const query = new URLSearchParams({ page: String(emailPage) }); if (status) query.set('status', status);
  const request = ++emailRequest;
  try {
    const data = await adminApi(`/emails?${query}`);
    if (request !== emailRequest) return;
    emailTotal = Number(data.total) || 0;
    emailPageSize = Number(data.page_size) || data.items?.length || null;
    const target = document.getElementById('email-list');
    if (!data.items?.length) replace(target, el('p', 'empty', 'Chưa có email phù hợp.'));
    else replace(target, ...data.items.map(email => {
      const row = el('div', 'guest-card');
      const title = el('div', 'actions'); title.append(el('strong', '', `${email.guest_name || 'Khách'} · ${email.to_email}`), badge(email.status, emailName));
      row.append(title, el('div', '', `Mẫu ${email.template} · ${dateTime(email.created_at)} · Số lần thử: ${email.attempts}`));
      if (email.last_error) {
        const label = email.status === 'skipped' ? 'Lý do' : 'Lỗi';
        row.append(el('small', '', `${label}: ${email.last_error}`));
      }
      if (email.status === 'failed') {
        const retry = el('button', 'secondary', 'Gửi lại'); retry.type = 'button';
        retry.addEventListener('click', () => busy(retry, async () => {
          if (!confirm(`Gửi lại email đến ${email.to_email}?`)) return;
          try { await adminApi(`/emails/${email.id}/retry`, { method: 'POST' }); report(notice, 'Đã xếp lại email vào hàng gửi.', true); await loadEmails(); }
          catch (error) { report(notice, error); }
        })); row.append(retry);
      }
      return row;
    }));
    document.getElementById('email-page').textContent = `Trang ${emailPage} · ${number(emailTotal)} email`;
    document.getElementById('email-prev').disabled = emailPage <= 1;
    document.getElementById('email-next').disabled = !data.items?.length || (emailPageSize !== null && emailPage * emailPageSize >= emailTotal);
  } catch (error) { if (request === emailRequest) report(notice, error); }
}
const initialEmailStatus = new URLSearchParams(location.search).get('email_status');
if (['queued', 'sent', 'failed', 'skipped'].includes(initialEmailStatus)) document.getElementById('email-status').value = initialEmailStatus;
document.getElementById('email-status').addEventListener('change', () => { emailPage = 1; loadEmails(); });
document.getElementById('email-prev').addEventListener('click', () => { emailPage--; loadEmails(); });
document.getElementById('email-next').addEventListener('click', () => { emailPage++; loadEmails(); });
if (await initAdmin('settings')) {
  try { await Promise.all([loadSettings(), loadUsers(), loadEmails(), loadDocuments()]); clearReport(notice); }
  catch (error) { report(notice, error); }
}
