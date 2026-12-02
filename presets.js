import { store, money } from './utils.js';

// Готовые смены хранятся в настройках, поэтому попадают и в резервную копию.
// Смена: { id, name, from: 'ЧЧ:ММ', to: 'ЧЧ:ММ', type: 'fixed' | 'percent' | 'both', fixed, pct }
const cfg = () => store.get('settings', {});
export const savePresets = list => store.set('settings', { ...cfg(), shiftPresets: list });

export function getPresets() {
  const c = cfg();
  if (Array.isArray(c.shiftPresets)) return c.shiftPresets;
  // Первый запуск: если оплату уже вводили на экране смены, делаем из неё первую готовую смену
  const type = c.salaryType || 'fixed', fixed = +c.salaryFixed || 0, pct = +c.salaryPct || 0;
  const ok = type === 'percent' ? pct > 0 : type === 'fixed' ? fixed > 0 : fixed > 0 && pct > 0;
  const list = ok ? [{ id: Date.now(), name: 'Моя смена', from: '10:00', to: '22:00', type, fixed: type === 'percent' ? 0 : fixed, pct: type === 'fixed' ? 0 : pct }] : [];
  savePresets(list);
  return list;
}

export const payText = p => p.type === 'percent' ? `${p.pct}% от продаж` : p.type === 'both' ? `${money(p.fixed)} + ${p.pct}%` : `${money(p.fixed)} за выход`;

const mins = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };

// Длина смены: если конец раньше начала (или равен), смена идёт через полночь
export function spanText(from, to) {
  let d = mins(to) - mins(from);
  if (d <= 0) d += 1440;
  const h = Math.floor(d / 60), m = d % 60;
  return m ? `${h} ч ${m} мин` : `${h} ч`;
}

// Когда смена должна закончиться по плану (в миллисекундах), считая от фактического начала
export function plannedEnd(startedAt, from, to) {
  if (!from || !to) return null;
  const s = new Date(startedAt), e = new Date(s), [h, m] = to.split(':').map(Number);
  e.setHours(h, m, 0, 0);
  if (mins(to) <= mins(from) && e <= s) e.setDate(e.getDate() + 1);
  return e.getTime();
}
