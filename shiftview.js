import { icon, toast, esc, hhmm, money, dur, shortDate } from './utils.js';
import { activeShift, startShift, shiftStats, addTip, endShift, pastShifts } from './shifts.js';
import { getActiveOrders } from './orders.js';
import { getPresets, savePresets, payText, spanText, plannedEnd } from './presets.js';

const head = (t, s = '') => `<h1 class="h1">${t}</h1>${s ? `<p class="sub">${s}</p>` : ''}`;
const typeText = (t, v, p) => t === 'percent' ? `${v}% от продаж` : t === 'both' ? `${money(v)} + ${p}% от продаж` : `${money(v)} за смену`;
const left = end => { const d = end - Date.now(); return d > 0 ? `осталось ${dur(d)}` : -d < 6e4 ? 'плановое время вышло' : `плановое время вышло ${dur(-d)} назад`; };

export async function renderShift() {
  const sh = await activeShift();
  if (!sh) {
    const n = getPresets().length;
    return head('Смена', 'Смена не начата') + `<div class="card pad" style="margin-top:14px">
      <p class="sub" style="margin-bottom:12px">${n ? `Готовых смен: ${n}. Нажмите и выберите нужную.` : 'Готовых смен пока нет. Создайте первую в следующем окне.'}</p>
      <button class="btn" data-sstart>Начать смену</button></div>
      <p class="sub" style="margin-top:10px">Оплаты засчитываются в продажи только во время смены.</p>`;
  }
  const s = await shiftStats(sh), end = plannedEnd(sh.startedAt, sh.plannedFrom, sh.plannedTo);
  const cells = [['Время', `<span data-since="${sh.startedAt}">${dur(Date.now() - sh.startedAt)}</span>`], ['Заказов', s.orders], ['Столов', s.tables], ['Продажи', money(s.sales)], ['Чаевые', money(s.tips)], ['Заработок', money(s.earn)]];
  return head(sh.name ? esc(sh.name) : 'Смена', `Начало в ${hhmm(sh.startedAt)} · ${typeText(sh.salaryType, sh.salaryValue, sh.salaryPercent)}`) +
    `<div class="sgrid">${cells.map(([l, v]) => `<div class="card sc"><span>${l}</span><b>${v}</b></div>`).join('')}</div>
    ${end ? `<p class="sub">По плану ${esc(sh.plannedFrom)}–${esc(sh.plannedTo)} · <span data-until="${end}">${left(end)}</span></p>` : ''}
    <p class="sub">Заработок без чаевых, чаевые считаются отдельно.</p>
    <div class="btns eq" style="margin-top:14px"><button class="btn ghost" data-stip>Чаевые</button><button class="btn" data-send>Завершить</button></div>`;
}

export async function renderHistory() {
  const list = await pastShifts();
  const back = `<button class="mini" data-go="more">Назад</button>`;
  if (!list.length) return `<div class="row">${head('История смен')}${back}</div><div class="card" style="margin-top:14px"><div class="empty">${icon('clock')}<b>Завершённых смен нет</b><p>Здесь появятся смены после их завершения.</p></div></div>`;
  return `<div class="row">${head('История смен')}${back}</div><div class="list">${list.map(s => `
    <div class="card ocard"><div class="row"><b>${shortDate(s.startedAt)}${s.name ? ' · ' + esc(s.name) : ''}</b><span class="sub">${dur(s.duration)} · заказов: ${s.orderCount}</span></div>
    <div class="hrow"><span>Продажи <b>${money(s.totalSales)}</b></span><span>Чаевые <b>${money(s.tips)}</b></span><span>Заработок <b>${money(s.earnings)}</b></span></div></div>`).join('')}</div>`;
}

function sheet(html) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet">${html}</div>`;
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-c]')) bg.remove(); });
  document.body.appendChild(bg);
  return bg;
}
const xb = `<button class="x" data-c aria-label="Закрыть">${icon('x')}</button>`;

// Окно выбора готовой смены. «+» справа сверху создаёт новую, карандаш правит выбранную.
function chooser(refresh) {
  const list = getPresets();
  const body = list.length
    ? `<div class="plist">${list.map(p => `<div class="card preset">
        <button class="pmain" data-pick="${p.id}"><b>${esc(p.name)}</b><span class="sub">${esc(p.from)}–${esc(p.to)} · ${spanText(p.from, p.to)}</span><span class="sub">${payText(p)}</span></button>
        <button class="pedit" data-eshift="${p.id}" aria-label="Изменить смену ${esc(p.name)}">${icon('edit')}</button></div>`).join('')}</div>`
    : `<div class="empty">${icon('clock')}<b>Готовых смен нет</b><p>Нажмите «+» справа сверху и создайте первую: название, время и оплату.</p></div>`;
  const bg = sheet(`<div class="row"><b>Выберите смену</b><div class="hbtns"><button class="plusb" data-nshift aria-label="Создать смену">${icon('plus')}</button>${xb}</div></div>${body}`);
  bg.addEventListener('click', async e => {
    if (e.target.closest('[data-nshift]')) { bg.remove(); return editor(null, () => chooser(refresh)); }
    const ed = e.target.closest('[data-eshift]');
    if (ed) { bg.remove(); return editor(list.find(p => p.id === +ed.dataset.eshift), () => chooser(refresh)); }
    const pk = e.target.closest('[data-pick]');
    if (!pk) return;
    const p = list.find(x => x.id === +pk.dataset.pick);
    if (!p) return;
    pk.disabled = true;
    const ok = await startShift(p.type, p.type === 'percent' ? p.pct : p.fixed, p.type === 'both' ? p.pct : 0, { name: p.name, from: p.from, to: p.to });
    bg.remove(); toast(ok ? `Смена «${p.name}» началась` : 'Смена уже идёт'); refresh();
  });
}

// Создание и правка готовой смены. back — вернуться к списку.
function editor(p, back) {
  const d = p ? { ...p } : { id: null, name: '', from: '10:00', to: '22:00', type: 'fixed', fixed: '', pct: '' };
  let ask = false; // подтверждение удаления
  const bg = sheet(''), box = bg.querySelector('.sheet');
  const draw = () => {
    box.innerHTML = `<div class="row"><b>${p ? 'Изменить смену' : 'Новая смена'}</b>${xb}</div>
      <label class="lbl" for="pn">Название</label><input id="pn" value="${esc(d.name)}" placeholder="Например: Полная смена" maxlength="30">
      <div class="two"><div><label class="lbl" for="pf">Начало</label><input id="pf" type="time" value="${esc(d.from)}"></div>
        <div><label class="lbl" for="pt">Конец</label><input id="pt" type="time" value="${esc(d.to)}"></div></div>
      <p class="lbl">Как считать заработок</p>
      <div class="seg three" role="group">${[['fixed', 'Ставка'], ['percent', '% от продаж'], ['both', 'Ставка + %']].map(([k, l]) => `<button data-ptype="${k}" aria-pressed="${d.type === k}">${l}</button>`).join('')}</div>
      ${d.type !== 'percent' ? `<label class="lbl" for="pfx">Ставка за выход, ₸</label><input id="pfx" type="number" inputmode="decimal" min="0" value="${d.fixed || ''}">` : ''}
      ${d.type !== 'fixed' ? `<label class="lbl" for="ppc">Процент от продаж, %</label><input id="ppc" type="number" inputmode="decimal" min="0" max="100" value="${d.pct || ''}">` : ''}
      <div class="btns eq">${p ? `<button class="btn ghost" data-pdel>${ask ? 'Точно удалить?' : 'Удалить'}</button>` : '<button class="btn ghost" data-pback>Назад</button>'}<button class="btn" data-psave>Сохранить</button></div>`;
  };
  draw();
  box.addEventListener('input', e => {
    const k = { pn: 'name', pf: 'from', pt: 'to', pfx: 'fixed', ppc: 'pct' }[e.target.id];
    if (k) d[k] = e.target.value;
  });
  box.addEventListener('click', e => {
    const t = e.target, ty = t.closest('[data-ptype]');
    if (ty) { d.type = ty.dataset.ptype; return draw(); }
    if (t.closest('[data-pback]')) { bg.remove(); return back(); }
    if (t.closest('[data-pdel]')) {
      if (!ask) { ask = true; return draw(); }
      savePresets(getPresets().filter(x => x.id !== p.id));
      bg.remove(); toast('Смена удалена'); return back();
    }
    if (t.closest('[data-psave]')) {
      const name = d.name.trim(), fx = +d.fixed, pc = +d.pct;
      if (!name) return toast('Введите название смены');
      if (!d.from || !d.to) return toast('Укажите время начала и конца');
      if (d.type !== 'percent' && !(fx > 0)) return toast('Укажите ставку за выход');
      if (d.type !== 'fixed' && !(pc > 0 && pc <= 100)) return toast('Укажите процент от 1 до 100');
      const rec = { id: d.id ?? Date.now(), name, from: d.from, to: d.to, type: d.type, fixed: d.type === 'percent' ? 0 : fx, pct: d.type === 'fixed' ? 0 : pc };
      const list = getPresets(), i = list.findIndex(x => x.id === rec.id);
      if (i >= 0) list[i] = rec; else list.push(rec);
      savePresets(list);
      bg.remove(); toast('Смена сохранена'); back();
    }
  });
}

async function tipSheet(refresh) {
  const bg = sheet(`<div class="row"><b>Чаевые</b>${xb}</div>
    <input id="ta" type="number" inputmode="decimal" min="1" placeholder="Сумма, ₸">
    <div class="btns eq"><button class="btn" data-m="cash">Наличные</button><button class="btn" data-m="card">Карта</button></div>`);
  bg.querySelector('#ta').focus();
  bg.addEventListener('click', async e => {
    const m = e.target.closest('[data-m]');
    if (!m) return;
    const amount = +bg.querySelector('#ta').value, sh = await activeShift();
    if (!(amount > 0) || !sh) return toast('Введите сумму чаевых');
    m.disabled = true;
    await addTip(sh.id, amount, m.dataset.m);
    bg.remove(); toast('Чаевые добавлены'); refresh();
  });
}

async function endSheet(refresh) {
  const sh = await activeShift(); if (!sh) return;
  const s = await shiftStats(sh), open = (await getActiveOrders()).length, now = Date.now();
  const rows = [...(sh.name ? [['Смена', esc(sh.name)]] : []), ['Начало', hhmm(sh.startedAt)], ['Окончание', hhmm(now)], ['Длительность', dur(now - sh.startedAt)], ['Заказов', s.orders], ['Продажи', money(s.sales)], ['Чаевые', money(s.tips)], ['Заработок', money(s.earn)]];
  const bg = sheet(`<div class="row"><b>Итоги смены</b>${xb}</div>
    <div class="sumr">${rows.map(([l, v]) => `<div class="row"><span class="sub">${l}</span><b>${v}</b></div>`).join('')}</div>
    ${open ? `<p class="sub warn">Открытых столов: ${open}. Они не попадут в продажи, пока не оплачены.</p>` : ''}
    <div class="btns eq"><button class="btn ghost" data-c>Отмена</button><button class="btn" data-fin>Завершить смену</button></div>`);
  bg.querySelector('[data-fin]').onclick = async e => {
    e.currentTarget.disabled = true;
    await endShift(sh); bg.remove(); toast('Смена завершена'); refresh();
  };
}

export function bindShift(view, refresh) {
  view.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-sstart]')) return chooser(refresh);
    if (t.closest('[data-stip]')) return tipSheet(refresh);
    if (t.closest('[data-send]')) return endSheet(refresh);
  });
  // Время смены считается от сохранённой отметки, таймер лишь обновляет текст
  setInterval(() => {
    document.querySelectorAll('[data-since]').forEach(el => { el.textContent = dur(Date.now() - el.dataset.since); });
    document.querySelectorAll('[data-until]').forEach(el => { el.textContent = left(+el.dataset.until); });
  }, 30000);
}
