import { toast, esc, icon } from './utils.js';
import { getTables, addTable, updateTable, updateTables, deleteTable } from './tables.js';
import { getActiveOrders, tableState } from './orders.js';
import { limits } from './timers.js';
import { arrange } from './align.js';

// multi — столы, выделенные для выравнивания (в режиме «Выровнять»)
export const st = { edit: false, sel: null, del: false, align: false, multi: new Set() };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SHAPES = [['square', 'Квадрат'], ['round', 'Круг'], ['wide', 'Длинный'], ['oval', 'Овал'], ['tall', 'Высокий'], ['bar', 'Стойка']];
const RATIO = { square: [1, 1], round: [1, 1], wide: [1.6, 1], oval: [1.6, 1], tall: [1, 1.6], bar: [2.4, .7] };
const dims = (shape, s) => { const [w, h] = RATIO[shape] || RATIO.square; return { width: Math.round(s * w), height: Math.max(40, Math.round(s * h)), size: s }; };
const MAGNET = 7; // на каком расстоянии (px) стол «прилипает» к соседям при перетаскивании

export function renderPlan(tables, orders) {
  const busy = new Map(orders.map(o => [o.tableId, o]));
  for (const id of [...st.multi]) if (!tables.some(t => t.id === id)) st.multi.delete(id);
  const sel = !st.align && tables.find(t => t.id === st.sel);
  const isSel = id => st.edit && (st.align ? st.multi.has(id) : id === st.sel);
  const cells = tables.map(t => {
    const o = busy.get(t.id), s = o ? tableState(o, limits().long) : null;
    return `<div class="tbl ${t.shape} ${o ? 'busy st-' + s.k : ''} ${isSel(t.id) ? 'sel' : ''}" data-id="${t.id}" data-num="${t.number}"
      style="left:clamp(${t.width / 2}px,${t.positionX}%,calc(100% - ${t.width / 2}px));top:clamp(${t.height / 2}px,${t.positionY}%,calc(100% - ${t.height / 2}px));width:${t.width}px;height:${t.height}px"><b>${esc(t.number)}</b><small>${o ? s.t : 'свободен'}</small></div>`;
  }).join('');
  const hint = tables.length ? '' : `<div class="plan-empty"><b>Зал пуст</b><p>Нажмите «Расставить», затем «+ Стол», и двигайте столы пальцем.</p></div>`;
  let tool = '';
  if (st.edit && st.align) {
    const n = st.multi.size, B = (op, ic, label, ok) => `<button class="abtn" data-al="${op}" ${ok ? '' : 'disabled'}>${icon(ic)}<span>${label}</span></button>`;
    tool = `<div class="card tool">
      <div class="row"><b>${n ? `Выбрано: ${n}` : 'Выберите столы'}</b><div class="tgroup"><button class="mini" data-pall>Все</button><button class="mini" data-pnone>Снять</button></div></div>
      <div class="agrid">${B('left', 'alL', 'Слева', n > 1)}${B('hcenter', 'alC', 'По центру', n > 1)}${B('right', 'alR', 'Справа', n > 1)}${B('hdist', 'dH', 'Ровно ↔', n > 2)}
        ${B('top', 'alT', 'Сверху', n > 1)}${B('vcenter', 'alM', 'Посередине', n > 1)}${B('bottom', 'alB', 'Снизу', n > 1)}${B('vdist', 'dV', 'Ровно ↕', n > 2)}</div>
      <p class="sub">Нажимайте на столы, чтобы выделить, затем выберите выравнивание. «Ровно» делает одинаковые промежутки, нужно от 3 столов.</p></div>`;
  } else if (st.edit && sel) {
    tool = `
    <div class="card tool">
      <label class="tnum">№ <input id="tnum" type="number" inputmode="numeric" min="1" value="${sel.number}"></label>
      <div class="tgroup">${SHAPES.map(([k, l]) => `<button class="mini ${sel.shape === k ? 'on' : ''}" data-shape="${k}">${l}</button>`).join('')}</div>
      <div class="tgroup"><button class="mini" data-size="-1" aria-label="Меньше">−</button><button class="mini" data-size="1" aria-label="Больше">+</button>
      <button class="mini" data-pdup>Копия</button>
      <button class="mini del ${st.del ? 'on' : ''}" data-pdel>${st.del ? 'Точно удалить?' : 'Удалить'}</button></div>
    </div>`;
  } else if (st.edit && tables.length) {
    tool = '<p class="sub" style="margin-top:10px">Нажмите на стол, чтобы изменить его, и перетащите, чтобы передвинуть. Рядом с другим столом он сам «прилипнет» по линии.</p>';
  }
  return `<div class="row phead"><span class="sub">${tables.length ? `Столов: ${tables.length}` : ''}</span>
    <button class="mini ${st.edit ? 'on' : ''}" data-pedit>${st.edit ? 'Готово' : 'Расставить'}</button></div>
    ${st.edit ? `<div class="tgroup etools"><button class="mini" data-padd>+ Стол</button><button class="mini ${st.align ? 'on' : ''}" data-palign>Выровнять</button></div>` : ''}
    <div class="plan ${st.edit ? 'edit' : ''} ${st.align ? 'align' : ''}" id="plan">${cells}${hint}</div>${tool}`;
}

// Один набор обработчиков на экран (делегирование). refresh — перерисовать зал, openTable — записать заказ на стол.
export function bindPlan(view, refresh, openTable) {
  let drag = null, adding = false;
  const cur = async () => (await getTables()).find(t => t.id === st.sel);

  // Выравнивание выделенных столов: считаем в пикселях, сохраняем обратно в процентах
  async function alignTables(op) {
    const plan = view.querySelector('#plan');
    if (!plan) return;
    const W = plan.clientWidth, H = plan.clientHeight;
    const boxes = (await getTables()).filter(t => st.multi.has(t.id)).map(t => ({
      id: t.id, w: t.width, h: t.height,
      cx: clamp(t.positionX * W / 100, t.width / 2, W - t.width / 2), cy: clamp(t.positionY * H / 100, t.height / 2, H - t.height / 2)
    }));
    if (boxes.length < (op === 'hdist' || op === 'vdist' ? 3 : 2)) return toast('Выделите больше столов');
    arrange(boxes, op);
    await updateTables(boxes.map(b => ({
      id: b.id,
      positionX: clamp(b.cx / W * 100, b.w / 2 / W * 100, 100 - b.w / 2 / W * 100),
      positionY: clamp(b.cy / H * 100, b.h / 2 / H * 100, 100 - b.h / 2 / H * 100)
    })));
  }

  view.addEventListener('click', async e => {
    const T = e.target;
    if (T.closest('[data-pedit]')) { st.edit = !st.edit; st.sel = null; st.del = false; st.align = false; st.multi.clear(); return refresh(); }
    if (T.closest('[data-padd]')) {
      if (adding) return; adding = true; // защита от двойного нажатия
      try { st.align = false; st.multi.clear(); st.sel = (await addTable()).id; st.del = false; } finally { adding = false; }
      return refresh();
    }
    if (T.closest('[data-palign]')) {
      st.align = !st.align; st.multi.clear(); st.del = false;
      if (st.align && st.sel) st.multi.add(st.sel); // выбранный стол сразу попадает в выделение
      st.sel = null;
      return refresh();
    }
    const tbl = T.closest('.tbl');
    if (tbl && !st.edit) return openTable(+tbl.dataset.num);
    if (tbl && st.align) {
      const id = +tbl.dataset.id;
      if (st.multi.has(id)) st.multi.delete(id); else st.multi.add(id);
      return refresh();
    }
    if (st.align) {
      if (T.closest('[data-pall]')) { (await getTables()).forEach(t => st.multi.add(t.id)); return refresh(); }
      if (T.closest('[data-pnone]')) { st.multi.clear(); return refresh(); }
      const al = T.closest('[data-al]');
      if (al) { await alignTables(al.dataset.al); return refresh(); }
      return;
    }
    const t = st.sel && await cur();
    if (!t) return;
    const sh = T.closest('[data-shape]');
    if (sh) { await updateTable(t.id, { shape: sh.dataset.shape, ...dims(sh.dataset.shape, t.size ?? t.height) }); return refresh(); }
    const sz = T.closest('[data-size]');
    if (sz) { await updateTable(t.id, dims(t.shape, clamp((t.size ?? t.height) + 8 * +sz.dataset.size, 44, 120))); return refresh(); }
    if (T.closest('[data-pdup]')) {
      if (adding) return; adding = true;
      try {
        // Копия встаёт рядом: справа от оригинала, а если не помещается, то слева
        const W = view.querySelector('#plan').clientWidth, hw = t.width / 2 / W * 100, step = (t.width + 10) / W * 100;
        const x = clamp(t.positionX + step <= 100 - hw ? t.positionX + step : t.positionX - step, hw, 100 - hw);
        st.sel = (await addTable({ shape: t.shape, width: t.width, height: t.height, size: t.size ?? t.height, positionX: x, positionY: t.positionY })).id;
        st.del = false;
      } finally { adding = false; }
      return refresh();
    }
    if (T.closest('[data-pdel]')) {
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

  // Перетаскивание: стол держится за то место, где его взяли, и «прилипает» к линиям соседних столов
  view.addEventListener('pointerdown', e => {
    const el = e.target.closest('.tbl');
    if (!st.edit || st.align || !el) return;
    const plan = el.parentElement, pr = plan.getBoundingClientRect(), ox = pr.left + plan.clientLeft, oy = pr.top + plan.clientTop;
    const er = el.getBoundingClientRect();
    const others = [...plan.querySelectorAll('.tbl')].filter(x => x !== el).map(x => {
      const r = x.getBoundingClientRect();
      return { l: r.left - ox, r: r.right - ox, t: r.top - oy, b: r.bottom - oy, cx: (r.left + r.right) / 2 - ox, cy: (r.top + r.bottom) / 2 - oy };
    });
    drag = { el, plan, id: +el.dataset.id, ox, oy, W: plan.clientWidth, H: plan.clientHeight, others, moved: false,
      dx: e.clientX - (er.left + er.right) / 2, dy: e.clientY - (er.top + er.bottom) / 2 };
    el.setPointerCapture(e.pointerId);
    if (st.sel !== drag.id) { st.sel = drag.id; st.del = false; }
  });
  const guide = (d, k) => d[k] ||= Object.assign(document.createElement('div'), { className: 'guide ' + k }), put = (d, k, show, pos) => {
    const g = guide(d, k);
    if (!g.isConnected) d.plan.appendChild(g);
    g.style.display = show ? '' : 'none';
    if (show) g.style[k === 'v' ? 'left' : 'top'] = pos + 'px';
  };
  view.addEventListener('pointermove', e => {
    const d = drag;
    if (!d) return;
    const w = d.el.offsetWidth, h = d.el.offsetHeight;
    let x = clamp(e.clientX - d.dx - d.ox, w / 2, d.W - w / 2), y = clamp(e.clientY - d.dy - d.oy, h / 2, d.H - h / 2);
    let bx = MAGNET + 1, by = MAGNET + 1, sx = x, sy = y, gx = 0, gy = 0;
    for (const o of d.others) {
      for (const m of [-w / 2, 0, w / 2]) for (const g of [o.l, o.cx, o.r]) { const k = Math.abs(x + m - g); if (k < bx) { bx = k; sx = g - m; gx = g; } }
      for (const m of [-h / 2, 0, h / 2]) for (const g of [o.t, o.cy, o.b]) { const k = Math.abs(y + m - g); if (k < by) { by = k; sy = g - m; gy = g; } }
    }
    if (bx <= MAGNET) x = clamp(sx, w / 2, d.W - w / 2);
    if (by <= MAGNET) y = clamp(sy, h / 2, d.H - h / 2);
    put(d, 'v', bx <= MAGNET, gx); put(d, 'h', by <= MAGNET, gy);
    d.x = x; d.y = y; d.moved = true;
    d.el.style.left = x / d.W * 100 + '%'; d.el.style.top = y / d.H * 100 + '%';
  });
  const end = async () => {
    if (!drag) return;
    const d = drag; drag = null;
    d.v?.remove(); d.h?.remove();
    if (d.moved) await updateTable(d.id, { positionX: d.x / d.W * 100, positionY: d.y / d.H * 100 });
    refresh();
  };
  view.addEventListener('pointerup', end);
  view.addEventListener('pointercancel', end);
}
