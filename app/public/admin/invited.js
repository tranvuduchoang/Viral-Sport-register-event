import { adminApi, el, replace, report, clearReport, badge, dateTime, number, inputValue, field } from './api.js';
import { initAdmin, busy } from './ui.js';

const notice = document.getElementById('page-notice');
const orgForm = document.getElementById('org-form');
const inviteForm = document.getElementById('invite-form');
const importForm = document.getElementById('import-form');
let page = 1, total = 0, inviteRequest = 0;

async function loadOrganizations() {
  const { items = [] } = await adminApi('/organizations');
  const list = document.getElementById('org-list');
  if (!items.length) replace(list, el('p', 'empty', 'Chưa có tổ chức mời.'));
  else {
    const table = el('table'), head = el('thead'), tr = el('tr'), body = el('tbody');
    ['Tên', 'Hạn mức', 'Đã mời', 'Check-in', 'Thao tác'].forEach(x => tr.append(el('th', '', x))); head.append(tr);
    for (const org of items) {
      const row = el('tr');
      [org.name, org.quota == null ? '—' : number(org.quota), number(org.invited_count), number(org.checked_in_count)].forEach(x => row.append(el('td', '', x)));
      const actions = el('td'); const edit = el('button', 'secondary', 'Sửa'); edit.type = 'button';
      edit.addEventListener('click', () => busy(edit, async () => {
        const name = prompt('Tên tổ chức', org.name); if (name === null) return;
        const quotaText = prompt('Hạn mức riêng; để trống nếu không có', org.quota ?? ''); if (quotaText === null) return;
        const quota = quotaText.trim() === '' ? null : Number(quotaText);
        if (!name.trim() || (quota !== null && (!Number.isInteger(quota) || quota < 0))) return report(notice, 'Tên hoặc hạn mức không hợp lệ.');
        try { await adminApi(`/organizations/${org.id}`, { method: 'PATCH', body: { name: name.trim(), quota } }); report(notice, 'Đã sửa tổ chức.', true); await loadOrganizations(); }
        catch (error) { report(notice, error); }
      }));
      const del = el('button', 'danger', 'Xoá'); del.type = 'button';
      del.addEventListener('click', () => busy(del, async () => {
        if (!confirm(`Xoá tổ chức ${org.name}? Không thể xoá nếu còn khách mời.`)) return;
        try { await adminApi(`/organizations/${org.id}`, { method: 'DELETE' }); report(notice, 'Đã xoá tổ chức.', true); await loadOrganizations(); }
        catch (error) { report(notice, error); }
      })); actions.append(edit, del); row.append(actions); body.append(row);
    }
    table.append(head, body); replace(list, table);
  }
  for (const [select, placeholder] of [
    [field(inviteForm, 'inviter_org_id'), 'Chọn tổ chức'],
    [field(importForm, 'default_org_id'), '— Không dùng —']
  ]) {
    const previous = select.value;
    const empty = el('option', '', placeholder); empty.value = '';
    replace(select, empty, ...items.map(org => { const option = el('option', '', org.name); option.value = org.id; return option; }));
    if (items.some(org => String(org.id) === previous)) select.value = previous;
  }
}
async function loadInvited() {
  const target = document.getElementById('invite-list');
  const request = ++inviteRequest;
  try {
    const data = await adminApi(`/guests?type=invited&page=${page}&page_size=50&sort=-created_at`);
    if (request !== inviteRequest) return;
    total = Number(data.total) || 0;
    if (!data.items?.length) replace(target, el('p', 'empty', 'Chưa có khách mời ở trang này.'));
    else {
      const table = el('table'), head = el('thead'), tr = el('tr'), body = el('tbody');
      ['Mã', 'Khách', 'Tổ chức mời', 'Trạng thái', 'Check-in'].forEach(x => tr.append(el('th', '', x))); head.append(tr);
      for (const g of data.items) {
        const row = el('tr');
        row.append(el('td', '', g.code), el('td', '', `${g.salutation} ${g.full_name}`), el('td', '', g.inviter_org?.name || '—'));
        const status = el('td'); status.append(badge(g.status)); row.append(status, el('td', '', dateTime(g.checked_in_at))); body.append(row);
      }
      table.append(head, body); replace(target, table);
    }
    const pages = Math.max(1, Math.ceil(total / 50));
    document.getElementById('invite-page').textContent = `Trang ${page}/${pages} · ${number(total)} khách`;
    document.getElementById('invite-prev').disabled = page <= 1;
    document.getElementById('invite-next').disabled = page >= pages;
  } catch (error) { if (request === inviteRequest) report(notice, error); }
}
orgForm.addEventListener('submit', event => { event.preventDefault(); const button = orgForm.querySelector('button'); busy(button, async () => {
  const name = inputValue(orgForm, 'name'); const rawQuota = inputValue(orgForm, 'quota');
  try {
    await adminApi('/organizations', { method: 'POST', body: { name, quota: rawQuota === '' ? null : Number(rawQuota) } });
    orgForm.reset(); report(notice, 'Đã thêm tổ chức.', true); await loadOrganizations();
  } catch (error) { report(notice, error); }
}); });
inviteForm.addEventListener('submit', event => { event.preventDefault(); const button = inviteForm.querySelector('button'); busy(button, async () => {
  const body = Object.fromEntries(['salutation', 'full_name', 'organization', 'position', 'phone', 'email', 'note'].map(key => [key, inputValue(inviteForm, key)]));
  body.inviter_org_id = Number(inputValue(inviteForm, 'inviter_org_id'));
  body.send_email = field(inviteForm, 'send_email').checked;
  try {
    const result = await adminApi('/invited', { method: 'POST', body });
    report(notice, `Đã thêm khách mời ${result.guest.code}.`, true); inviteForm.reset(); page = 1;
    await Promise.all([loadOrganizations(), loadInvited()]);
  } catch (error) { report(notice, error); }
}); });
function showImportResult(result, dryRun) {
  const skipped = result.skipped || [];
  const target = document.getElementById('import-results');
  const summary = dryRun
    ? `File có ${number(result.total)} dòng: ${number(result.valid)} dòng hợp lệ, ${number(skipped.length)} dòng lỗi.`
    : `Đã tạo ${number(result.created)} khách mời.`;
  const parts = [el('strong', '', summary)];
  if (result.without_email > 0) parts.push(el('p', '', `${number(result.without_email)} khách không có email sẽ không nhận thư mời / mã QR.`));
  if (skipped.length) {
    const list = el('ul', 'results-list import-errors');
    for (const skip of skipped) {
      const message = Array.isArray(skip.errors) && skip.errors.length ? skip.errors.join('; ') : skip.error || 'Không rõ lỗi';
      list.append(el('li', '', `Dòng ${skip.row}: ${message}`));
    }
    parts.push(list);
  }
  replace(target, ...parts);
}
async function importExcel(dryRun, button) {
  const file = field(importForm, 'file').files[0];
  if (!file || !file.name.toLowerCase().endsWith('.xlsx')) return report(notice, 'Hãy chọn file .xlsx hợp lệ.');
  if (!dryRun) {
    const message = 'Tạo khách mời từ file này? Các dòng lỗi sẽ bị bỏ qua.' +
      (field(importForm, 'send_email').checked ? '\nKhách có email sẽ nhận thư mời ngay.' : '');
    if (!confirm(message)) return;
  }
  return busy(button, async () => {
    const buttons = [...importForm.querySelectorAll('button')];
    buttons.forEach(item => { item.disabled = true; });
    const data = new FormData();
    data.append('file', file);
    data.append('send_email', String(field(importForm, 'send_email').checked));
    data.append('dry_run', String(dryRun));
    const defaultOrg = inputValue(importForm, 'default_org_id');
    if (defaultOrg) data.append('default_org_id', defaultOrg);
    try {
      const result = await adminApi('/invited/import', { method: 'POST', body: data });
      showImportResult(result, dryRun);
      clearReport(notice);
      if (!dryRun) {
        importForm.reset(); page = 1;
        await Promise.all([loadOrganizations(), loadInvited()]);
      }
    } catch (error) { report(notice, error); }
    finally { buttons.forEach(item => { if (item !== button) item.disabled = false; }); }
  });
}
importForm.addEventListener('submit', event => { event.preventDefault(); importExcel(false, importForm.querySelector('button[type="submit"]')); });
document.getElementById('check-import').addEventListener('click', event => importExcel(true, event.currentTarget));
document.getElementById('invite-prev').addEventListener('click', () => { page--; loadInvited(); });
document.getElementById('invite-next').addEventListener('click', () => { page++; loadInvited(); });
if (await initAdmin('invited')) {
  try { await Promise.all([loadOrganizations(), loadInvited()]); clearReport(notice); }
  catch (error) { report(notice, error); }
}
