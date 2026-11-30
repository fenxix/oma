import { tx, wrap, dbAll } from './database.js';

const byOrder = (a, b) => ((a.sortOrder ?? 1e9) - (b.sortOrder ?? 1e9)) || (a.id - b.id);
export const getCategories = async () => (await dbAll('categories')).sort(byOrder);
export const getAllDishes = async () => (await dbAll('menuItems')).sort(byOrder);
// Доступные блюда: для подсказок и автоцены при записи заказа
export const getMenu = async () => (await getAllDishes()).filter(m => m.isAvailable !== false);

export const saveCategory = c => tx(['categories'], async C => {
  if (c.id) return wrap(C.put({ ...(await wrap(C.get(c.id))), name: c.name, servingStage: c.servingStage ?? null }));
  const n = (await wrap(C.getAll())).length;
  return wrap(C.add({ name: c.name, servingStage: c.servingStage ?? null, sortOrder: n, createdAt: Date.now() }));
});
// Блюда удаляются вместе с категорией; старые заказы не меняются (в них копия названия и цены)
export const deleteCategory = id => tx(['categories', 'menuItems'], async (C, M) => {
  for (const d of await wrap(M.index('categoryId').getAll(id))) await wrap(M.delete(d.id));
  await wrap(C.delete(id));
});
export const saveDish = d => tx(['menuItems'], async M => {
  const now = Date.now();
  if (d.id) return wrap(M.put({ ...(await wrap(M.get(d.id))), ...d, updatedAt: now }));
  const { id: _noId, ...rest } = d; // id: undefined ломает автонумерацию IndexedDB
  return wrap(M.add({ image: null, isFavorite: false, ...rest, sortOrder: await wrap(M.count()), createdAt: now, updatedAt: now }));
});
export const deleteDish = id => tx(['menuItems'], M => wrap(M.delete(id)));
export const toggleFav = id => tx(['menuItems'], async M => {
  const d = await wrap(M.get(id));
  await wrap(M.put({ ...d, isFavorite: !d.isFavorite, updatedAt: Date.now() }));
});

// Порядок отображения: меняем местами с соседом (блюда — внутри своей категории)
const move = (name, same, id, dir) => tx([name], async S => {
  const all = (await wrap(S.getAll())).sort(byOrder).map((x, k) => ({ ...x, sortOrder: k }));
  const me = all.find(x => x.id === id), grp = all.filter(x => same(x, me));
  const i = grp.indexOf(me), nb = grp[i + dir];
  if (!nb) return;
  [me.sortOrder, nb.sortOrder] = [nb.sortOrder, me.sortOrder];
  for (const x of all) await wrap(S.put(x));
});
export const moveCategory = (id, dir) => move('categories', () => true, id, dir);
export const moveDish = (id, dir) => move('menuItems', (x, me) => x.categoryId === me.categoryId, id, dir);
