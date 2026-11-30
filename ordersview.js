import { getActiveOrders, getPaidOrders, tableState } from './orders.js';
import { limits } from './timers.js';
import { store, icon, esc, hhmm, money, shortDate } from './utils.js';

const FILTERS = [['all', 'Все'], ['new', 'Новые'], ['cooking', 'Готовятся'], ['ready', 'Готовы к подаче'], ['part', 'Частично поданы'], ['done', 'Полностью поданы']];
let cache = { orders: [], hist: [] }, q = '';
const match = (f, o) => {
  const it = o.items, un = it.filter(i => i.status !== 'served').length, sv = it.length - un;
  return f === 'all' || (f === 'new' && it.every(i => i.status === 'accepted')) || (f === 'cooking' && it.some(i => i.status === 'cooking'))
    || (f === 'ready' && it.some(i => i.status === 'ready')) || (f === 'part' && sv > 0 && un > 0) || (f === 'done' && un === 0);
};

function listHtml() {
  const f = store.get('ordFilter', 'all'), hist = store.get('ordHist', false), lim = limits().long;
  const rows = (hist ? cache.hist : cache.orders).filter(o => (hist || match(f, o)) && (!q || String(o.tableNumber).includes(q)));
  if (!rows.length) return `<div class="card"><div class="empty">${icon('list')}<b>${hist ? 'История пуста' : 'Заказов нет'}</b><p>${hist ? 'Оплаченные заказы появятся здесь.' : 'Ничего не найдено. Нажмите «+», чтобы записать заказ.'}</p></div></div>`;
  return rows.map(o => {
    if (hist) return `<div class="card ocard"><div class="row"><b>Стол ${esc(o.tableNumber)}</b><span class="sub">${shortDate(o.paidAt)}, ${hhmm(o.paidAt)} · ${o.paymentMethod === 'card' ? 'карта' : 'наличные'}</span></div>
      <p class="sub">${esc(o.items.map(i => i.nameSnapshot + (i.quantity > 1 ? ' ×' + i.quantity : '')).join(', '))}</p><b>${money(o.total)}</b></div>`;
    const s = tableState(o, lim), served = o.items.filter(i => i.status === 'served').length, pct = Math.round(served / o.items.length * 100);
    return `<div class="card ocard" data-open="${esc(o.tableNumber)}"><div class="row"><b>Стол ${esc(o.tableNumber)}</b><span class="st st-${s.k}">${s.t}</span></div>
      <div class="sub">${hhmm(o.createdAt)} · позиций: ${o.items.length}${o.total ? ' · ' + money(o.total) : ''}</div>
      <div class="sub clip">${esc(o.items.map(i => i.nameSnapshot + (i.quantity > 1 ? ' ×' + i.quantity : '')).join(', '))}</div>
      <div class="prog" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
      <div class="sub">Подано ${served} из ${o.items.length}</div></div>`;
  }).join('');
}

export async function renderOrders() {
  cache = { orders: await getActiveOrders(), hist: await getPaidOrders() };
  const f = store.get('ordFilter', 'all'), hist = store.get('ordHist', false);
  return `<h1 class="h1">Заказы</h1>
    <div class="seg" role="group" style="margin-top:10px"><button data-ohist="0" aria-pressed="${!hist}">Активные</button><button data-ohist="1" aria-pressed="${hist}">История</button></div>
    <input id="oq" class="search" type="search" inputmode="numeric" placeholder="Поиск по номеру стола" value="${esc(q)}">
    ${hist ? '' : `<div class="fchips">${FILTERS.map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-ofilter="${k}">${l}</button>`).join('')}</div>`}
    <div id="olist" class="list" style="margin-top:8px">${listHtml()}</div>`;
}

export function bindOrders(view, refresh) {
  view.addEventListener('click', e => {
    const f = e.target.closest('[data-ofilter]'), h = e.target.closest('[data-ohist]');
    if (f) { store.set('ordFilter', f.dataset.ofilter); refresh(); }
    if (h) { store.set('ordHist', h.dataset.ohist === '1'); refresh(); }
  });
  view.addEventListener('input', e => {
    if (e.target.id !== 'oq') return;
    q = e.target.value.trim();
    view.querySelector('#olist').innerHTML = listHtml();
  });
}
