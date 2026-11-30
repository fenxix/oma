import { toast, esc } from './utils.js';
import { getTables, addTable, updateTable, deleteTable } from './tables.js';
import { getActiveOrders, tableState } from './orders.js';
import { limits } from './timers.js';

export const st = { edit: false, sel: null, del: false };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SHAPES = [['square', 'Квадрат'], ['round', 'Круг'], ['wide', 'Длинный'], ['oval', 'Овал'], ['tall', 'Высокий'], ['bar', 'Стойка']];
const RATIO = { square: [1, 1], round: [1, 1], wide: [1.6, 1], oval: [1.6, 1], tall: [1, 1.6], bar: [2.4, .7] };
const dims = (shape, s) => { const [w, h] = RATIO[shape] || RATIO.square; return { width: Math.round(s * w), height: Math.max(40, Math.round(s * h)), size: s }; };

export function renderPlan(tables, orders) {
  const busy = new Map(orders.map(o => [o.tableId, o]));
  const sel = tables.find(t => t.id === st.sel);
  const cells = tables.map(t => {
    const o = busy.get(t.id), s = o ? tableState(o, limits().long) : null;
    return `<div class="tbl ${t.shape} ${o ? 'busy st-' + s.k : ''} ${t.id === st.sel && st.edit ? 'sel' : ''}" data-id="${t.id}" data-num="${t.number}"
      style="left:clamp(${t.width / 2}px,${t.positionX}%,calc(100% - ${t.width / 2}px));top:clamp(${t.height / 2}px,${t.positionY}%,calc(100% - ${t.height / 2}px));width:${t.width}px;height:${t.height}px"><b>${esc(t.number)}</b><small>${o ? s.t : 'свободен'}</small></div>`;
  }).join('');
  const hint = tables.length ? '' : `<div class="plan-empty"><b>Зал пуст</b><p>Нажмите «Расставить», затем «+ Стол», и двигайте столы пальцем.</p></div>`;
  const tool = st.edit && sel ? `
    <div class="card tool">
      <label class="tnum">№ <input id="tnum" type="number" inputmode="numeric" min="1" value="${sel.number}"></label>
      <div class="tgroup">${SHAPES.map(([k, l]) => `<button class="mini ${sel.shape === k ? 'on' : ''}" data-shape="${k}">${l}</button>`).join('')}</div>
      <div class="tgroup"><button class="mini" data-size="-1" aria-label="Меньше">−</button><button class="mini" data-size="1" aria-label="Больше">+</button>
      <button class="mini del ${st.del ? 'on' : ''}" data-pdel>${st.del ? 'Точно удалить?' : 'Удалить'}</button></div>
    </div>` : (st.edit && tables.length ? '<p class="sub" style="margin-top:10px">Нажмите на стол, чтобы изменить его, и перетащите, чтобы передвинуть.</p>' : '');
  return `<div class="row phead"><span class="sub">${tables.length ? `Столов: ${tables.length}` : ''}</span>
    <div class="tgroup">${st.edit ? '<button class="mini" data-padd>+ Стол</button>' : ''}<button class="mini ${st.edit ? 'on' : ''}" data-pedit>${st.edit ? 'Готово' : 'Расставить'}</button></div></div>
    <div class="plan ${st.edit ? 'edit' : ''}" id="plan">${cells}${hint}</div>${tool}`;
}

// Один набор обработчиков на экран (делегирование). refresh — перерисовать зал, openTable — записать заказ на стол.
export function bindPlan(view, refresh, openTable) {
  let drag = null, adding = false;
  const cur = async () => (await getTables()).find(t => t.id === st.sel);

  view.addEventListener('click', async e => {
    if (e.target.closest('[data-pedit]')) { st.edit = !st.edit; st.sel = null; st.del = false; return refresh(); }
    if (e.target.closest('[data-padd]')) {
      if (adding) return; adding = true; // защита от двойного нажатия
      try { st.sel = (await addTable()).id; st.del = false; } finally { adding = false; }
      return refresh();
    }
    const tbl = e.target.closest('.tbl');
    if (tbl && !st.edit) return openTable(+tbl.dataset.num);
    const t = st.sel && await cur();
    if (!t) return;
    const sh = e.target.closest('[data-shape]');
    if (sh) { await updateTable(t.id, { shape: sh.dataset.shape, ...dims(sh.dataset.shape, t.size ?? t.height) }); return refresh(); }
    const sz = e.target.closest('[data-size]');
    if (sz) { await updateTable(t.id, dims(t.shape, clamp((t.size ?? t.height) + 8 * +sz.dataset.size, 44, 120))); return refresh(); }
    if (e.target.closest('[data-pdel]')) {
      if (!st.del) { st.del = true; return refresh(); }
      if ((await getActiveOrders()).some(o => o.tableId === t.id)) { st.del = false; toast('Сначала закройте заказ этого стола'); return refresh(); }
      await deleteTable(t.id); st.sel = null; st.del = false; toast('Стол удалён'); refresh();
    }
  });

  view.addEventListener('change', async e => {
    if (e.target.id !== 'tnum') return;
    const n = Math.floor(+e.target.value), t = await cur();
    if (!t) return;
    if (!(n > 0) || (await getTables()).some(x => x.id !== t.id && x.number === n)) toast('Такой номер уже занят');
    else await updateTable(t.id, { number: n });
    refresh();
  });

  view.addEventListener('pointerdown', e => {
    const el = e.target.closest('.tbl');
    if (!st.edit || !el) return;
    drag = { el, id: +el.dataset.id, r: el.parentElement.getBoundingClientRect(), moved: false };
    el.setPointerCapture(e.pointerId);
    if (st.sel !== drag.id) { st.sel = drag.id; st.del = false; }
  });
  view.addEventListener('pointermove', e => {
    if (!drag) return;
    const hw = drag.el.offsetWidth / 2 / drag.r.width * 100, hh = drag.el.offsetHeight / 2 / drag.r.height * 100;
    drag.x = clamp((e.clientX - drag.r.left) / drag.r.width * 100, hw, 100 - hw);
    drag.y = clamp((e.clientY - drag.r.top) / drag.r.height * 100, hh, 100 - hh);
    drag.moved = true;
    drag.el.style.left = drag.x + '%'; drag.el.style.top = drag.y + '%';
  });
  const end = async () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.moved) await updateTable(d.id, { positionX: d.x, positionY: d.y });
    refresh();
  };
  view.addEventListener('pointerup', end);
  view.addEventListener('pointercancel', end);
}
