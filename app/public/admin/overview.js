import { adminApi, el, replace, report, number, dateTime } from './api.js';
import { initAdmin, busy } from './ui.js';

const notice = document.getElementById('page-notice');
const stats = document.getElementById('stats');
let loading = false;

function stat(label, value, extra, href) {
  const card = el('div', 'panel');
  card.append(el('div', 'stat-label', label), el('div', 'stat-value', value));
  if (extra) card.append(extra);
  if (href) { const link = el('a', '', 'Xem nhật ký email →'); link.href = href; card.append(link); }
  return card;
}
function bars(target, items) {
  const max = Math.max(1, ...items.map(item => Number(item.count) || 0));
  if (!items.length) return replace(target, el('p', 'empty', 'Chưa có dữ liệu.'));
  replace(target, ...items.map(item => {
    const row = el('div', 'bar-row');
    const track = el('div', 'bar-track');
    const fill = el('div', 'bar-fill'); fill.style.width = `${Math.max(0, Math.min(100, Number(item.count) / max * 100))}%`;
    track.append(fill); row.append(el('span', '', item.label), track, el('strong', '', number(item.count))); return row;
  }));
}
function verticalChart(target, items, labelKey) {
  if (!items.length) return replace(target, el('p', 'empty', 'Chưa có dữ liệu.'));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('chart-svg'); svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `${items.map(x => `${x[labelKey]}: ${x.count}`).join(', ')}`);
  const width = Math.max(330, items.length * 58 + 35), height = 215, max = Math.max(1, ...items.map(x => Number(x.count) || 0));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.style.width = `${width}px`;
  const make = (tag, attrs, content) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (content !== undefined) node.textContent = content;
    svg.append(node);
  };
  make('line', { x1: 25, y1: 174, x2: width - 5, y2: 174, stroke: '#b9c6dc' });
  items.forEach((item, i) => {
    const x = 35 + i * 58, h = Math.max(item.count ? 4 : 0, Number(item.count) / max * 135);
    make('rect', { x, y: 174 - h, width: 34, height: h, rx: 4, fill: '#1B3A8C' });
    make('text', { x: x + 17, y: 169 - h, 'text-anchor': 'middle', 'font-size': 12, fill: '#1c2945' }, number(item.count));
    const label = labelKey === 'date' ? String(item.date).split('-').slice(1).reverse().join('/') : String(item[labelKey]);
    make('text', { x: x + 17, y: 195, 'text-anchor': 'middle', 'font-size': 10, fill: '#617089' }, label);
  });
  replace(target, svg);
}
function render(data) {
  const limit = Number(data.limits?.max_public) || 150;
  const invitedLimit = Number(data.limits?.max_invited) || 50;
  const expected = Number(data.expected_total) || 0;
  const checked = Number(data.checked_in_total) || 0;
  const skipped = Number(data.emails?.skipped) || 0;
  const progress = el('div', 'progress'); const fill = el('span');
  fill.style.width = `${Math.min(100, (Number(data.public?.approved) || 0) / limit * 100)}%`;
  progress.append(fill);
  replace(stats,
    stat('Đã duyệt', `${number(data.public?.approved)}/${number(limit)}`, progress),
    stat('Chờ duyệt', number(data.public?.pending)),
    stat('Danh sách chờ', number(data.public?.waitlist)),
    stat('Khách mời BTC', `${number(data.invited?.total)}/${number(invitedLimit)}`),
    stat('Tại chỗ', number(data.walkin?.total)),
    stat('Đã check-in / Dự kiến', `${number(checked)}/${number(expected)}`, el('small', '', `${expected ? Math.round(checked / expected * 100) : 0}%`)),
    stat('Email lỗi', number(data.emails?.failed), skipped > 0 ? el('small', '', `Bỏ qua (lỗi thời): ${number(skipped)}`) : null,
      '/admin/settings?email_status=failed#emails')
  );
  const orgs = data.invited?.by_org || [];
  const orgTarget = document.getElementById('org-stats');
  if (!orgs.length) replace(orgTarget, el('p', 'empty', 'Chưa có tổ chức mời.'));
  else {
    const table = el('table'); const head = el('thead');
    const tr = el('tr'); ['Tổ chức', 'Đã mời', 'Đã check-in', 'Hạn mức'].forEach(x => tr.append(el('th', '', x))); head.append(tr);
    const body = el('tbody'); orgs.forEach(org => { const row = el('tr');
      [org.name, number(org.total), number(org.checked_in), org.quota == null ? 'Không giới hạn riêng' : number(org.quota)].forEach(x => row.append(el('td', '', x))); body.append(row);
    }); table.append(head, body); replace(orgTarget, table);
  }
  bars(document.getElementById('channels'), data.channels || []);
  bars(document.getElementById('interests'), data.interests || []);
  verticalChart(document.getElementById('checkin-chart'), data.checkins_by_slot || [], 'slot');
  verticalChart(document.getElementById('registration-chart'), data.registrations_by_day || [], 'date');
  document.getElementById('updated-at').textContent = `Cập nhật ${dateTime(new Date().toISOString())} · tự làm mới mỗi 30 giây`;
}
async function refresh() {
  if (loading || document.hidden) return;
  loading = true;
  try { render(await adminApi('/stats')); notice.hidden = true; }
  catch (error) { report(notice, error); }
  finally { loading = false; }
}
document.getElementById('send-reminders').addEventListener('click', event => busy(event.currentTarget, async () => {
  if (!confirm('Gửi email nhắc lịch cho tất cả khách đã duyệt và chưa được nhắc?')) return;
  try { const result = await adminApi('/reminders/send', { method: 'POST' }); report(notice, `Đã xếp hàng ${number(result.queued)} email nhắc lịch.`, true); await refresh(); }
  catch (error) { report(notice, error); }
}));
if (await initAdmin('overview')) { await refresh(); setInterval(refresh, 30000); document.addEventListener('visibilitychange', refresh); }
