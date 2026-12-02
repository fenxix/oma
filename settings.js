import { store, toast, esc, icon } from './utils.js';
import { getStages, setStages, DEFAULT_STAGES } from './stages.js';
import { STORES, autoBackup } from './backup.js';
import { tx, wrap } from './database.js';

const cfg = () => store.get('settings', {});
export async function renderSettings() {
  const c = cfg(), st = getStages();
  return `<div class="row"><h1 class="h1">Настройки</h1><button class="mini" data-go="more">Назад</button></div>
    <div class="card pad" style="margin-top:14px"><label class="lbl" for="sw">Ваше имя</label><input id="sw" value="${esc(c.waiterName || '')}" placeholder="Например: Айгерим">
      <label class="lbl" for="sr">Название ресторана</label><input id="sr" value="${esc(c.restaurantName || '')}">
      <p class="sub">Валюта: тенге (₸). Готовые смены и оплата настраиваются на экране «Смена», пороги таймеров на экране таймеров.</p></div>
    <div class="card pad" style="margin-top:10px"><label class="chk"><input type="checkbox" id="ssnd" ${c.soundEnabled ? 'checked' : ''}> Звуковой сигнал, когда позиция ждёт слишком долго</label>
      <p class="sub">Работает, пока приложение открыто на экране.</p></div>
    <div class="card pad" style="margin-top:10px"><b>Этапы подачи</b><p class="sub" style="margin:4px 0 8px">Порядок, в котором блюда подаются. Категории привязываются к этапам в «Моём меню».</p>
      ${st.map((s, i) => `<div class="srow"><span class="grow">${esc(s)}</span><button class="mini" data-sup="${i}" aria-label="Выше">↑</button><button class="mini" data-sdown="${i}" aria-label="Ниже">↓</button><button class="mini del" data-sdel="${i}" aria-label="Удалить">×</button></div>`).join('')}
      <div class="row" style="gap:8px;margin-top:8px"><input id="sa" placeholder="Свой этап" style="margin:0"><button class="mini" data-sadd>Добавить</button></div>
      <button class="mini" style="margin-top:8px" data-sreset>Вернуть стандартные</button></div>
    <div class="card pad" style="margin-top:10px"><b>Установка</b>
      ${window.__inst ? '<button class="btn" style="margin-top:8px" data-install>Установить приложение</button>' : '<p class="sub">В Chrome: меню ⋮ → «Установить приложение» или «Добавить на главный экран».</p>'}</div>
    <div class="card pad" style="margin:10px 0"><b>Сброс данных</b><p class="sub" style="margin:4px 0 10px">Удалит столы, заказы, смены, меню и заметки. Перед этим копия сохранится на телефоне.</p>
      <button class="btn ghost" data-wipe>Удалить все данные</button></div>`;
}

function wipeSheet(refresh) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet"><div class="row"><b>Удалить все данные?</b><button class="x" data-c aria-label="Закрыть">${icon('x')}</button></div>
    <p class="sub warn" style="margin:10px 0">Это действие нельзя отменить, но локальная копия сохранится: восстановить её можно в «Резервной копии».</p>
    <div class="btns eq"><button class="btn ghost" data-c>Отмена</button><button class="btn danger" data-go-wipe>Удалить</button></div></div>`;
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-c]')) bg.remove(); });
  bg.querySelector('[data-go-wipe]').onclick = async e => {
    e.currentTarget.disabled = true;
    await autoBackup(true);
    await tx(STORES, async (...S) => { for (const s of S) await wrap(s.clear()); });
    bg.remove(); toast('Данные удалены. Копия сохранена на телефоне', 4000); refresh();
  };
  document.body.appendChild(bg);
}

export function bindSettings(view, refresh) {
  view.addEventListener('change', e => {
    const k = { sw: 'waiterName', sr: 'restaurantName' }[e.target.id];
    if (k) { store.set('settings', { ...cfg(), [k]: e.target.value.trim() }); toast('Сохранено'); }
    if (e.target.id === 'ssnd') store.set('settings', { ...cfg(), soundEnabled: e.target.checked });
  });
  view.addEventListener('click', e => {
    const t = e.target, st = [...getStages()];
    const up = t.closest('[data-sup]'), dn = t.closest('[data-sdown]'), rm = t.closest('[data-sdel]');
    if (up && +up.dataset.sup > 0) { const i = +up.dataset.sup; [st[i - 1], st[i]] = [st[i], st[i - 1]]; setStages(st); return refresh(); }
    if (dn && +dn.dataset.sdown < st.length - 1) { const i = +dn.dataset.sdown; [st[i + 1], st[i]] = [st[i], st[i + 1]]; setStages(st); return refresh(); }
    if (rm) { if (st.length <= 1) return toast('Нужен хотя бы один этап'); st.splice(+rm.dataset.sdel, 1); setStages(st); return refresh(); }
    if (t.closest('[data-sadd]')) {
      const v = view.querySelector('#sa').value.trim();
      if (!v) return toast('Введите название этапа');
      if (st.includes(v)) return toast('Такой этап уже есть');
      setStages([...st, v]); return refresh();
    }
    if (t.closest('[data-sreset]')) { setStages([...DEFAULT_STAGES]); return refresh(); }
    if (t.closest('[data-install]') && window.__inst) { window.__inst.prompt(); window.__inst = null; refresh(); }
    if (t.closest('[data-wipe]')) wipeSheet(refresh);
  });
}
