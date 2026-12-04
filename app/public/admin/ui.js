import { api, el, report } from './api.js';

export async function initAdmin(active) {
  const shell = document.getElementById('admin-shell');
  const header = el('header', 'site-header');
  const top = el('div', 'header-top');
  const brands = el('a', 'brands'); brands.href = '/admin'; brands.setAttribute('aria-label', 'Trang tổng quan');
  for (const [src, alt] of [['/img/logo-ush.png', 'Đại học Thể dục Thể thao TP.HCM'], ['/img/logo-viralsport.png', 'Viral Sport']]) {
    const img = el('img'); img.src = src; img.alt = alt; brands.append(img);
  }
  top.append(brands, el('span', 'header-title', 'Quản trị hội thảo'));
  const account = el('span', 'account-name', 'Đang tải…'); top.append(account);
  const nav = el('nav', 'main-nav'); nav.setAttribute('aria-label', 'Điều hướng quản trị');
  for (const [label, href, key] of [
    ['Tổng quan', '/admin', 'overview'], ['Danh sách khách', '/admin/guests', 'guests'],
    ['Khách mời BTC', '/admin/invited', 'invited'], ['Cấu hình', '/admin/settings', 'settings'],
    ['Màn hình check-in', '/checkin', 'checkin']
  ]) {
    const link = el('a', '', label); link.href = href;
    if (active === key) link.setAttribute('aria-current', 'page');
    nav.append(link);
  }
  const logout = el('form'); logout.method = 'post'; logout.action = '/logout';
  const button = el('button', 'nav-logout', 'Đăng xuất'); button.type = 'submit'; logout.append(button); nav.append(logout);
  header.append(top, nav); shell.replaceChildren(header);
  try {
    const me = await api('/api/me');
    if (me.role !== 'admin') { location.assign('/checkin'); return null; }
    account.textContent = me.display_name || me.username;
    return me;
  } catch (error) {
    if (!location.pathname.startsWith('/login')) report(document.getElementById('page-notice'), error);
    return null;
  }
}

export function busy(button, task) {
  if (button.disabled) return Promise.resolve();
  button.disabled = true;
  return Promise.resolve().then(task).finally(() => { button.disabled = false; });
}
