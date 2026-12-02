import { tx, wrap, dbAll } from './database.js';

// Стартовое место для нового стола (сетка 3 в ряд), потом пользователь двигает сам. Позиция — % от плана.
export const slot = i => ({ positionX: 18 + (i % 3) * 32, positionY: 14 + (Math.floor(i / 3) % 4) * 24 });
export const getTables = async () => (await dbAll('tables')).sort((a, b) => a.number - b.number);

// base — необязательные свойства (форма, размер, место), например для копии стола
export const addTable = (base = {}) => tx(['tables'], async T => {
  const all = await wrap(T.getAll());
  const t = { number: all.reduce((m, x) => Math.max(m, x.number), 0) + 1, status: 'free', ...slot(all.length), width: 64, height: 64, size: 64, shape: 'square', createdAt: Date.now(), ...base };
  t.id = await wrap(T.add(t));
  return t;
});
export const updateTable = (id, patch) => tx(['tables'], async T => {
  const t = await wrap(T.get(id));
  if (t) await wrap(T.put({ ...t, ...patch }));
});
// Сразу несколько столов одной транзакцией: [{ id, ...поля }]
export const updateTables = patches => tx(['tables'], async T => {
  for (const { id, ...p } of patches) {
    const t = await wrap(T.get(id));
    if (t) await wrap(T.put({ ...t, ...p }));
  }
});
export const deleteTable = id => tx(['tables'], T => wrap(T.delete(id)));
