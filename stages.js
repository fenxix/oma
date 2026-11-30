import { store } from './utils.js';
export const DEFAULT_STAGES = ['Напитки', 'Холодные закуски', 'Салаты', 'Супы', 'Горячие закуски', 'Основные блюда', 'Десерты', 'Кофе и чай'];
export const getStages = () => { const s = store.get('settings', {}).stages; return Array.isArray(s) && s.length ? s : DEFAULT_STAGES; };
export const setStages = a => store.set('settings', { ...store.get('settings', {}), stages: a });
// Автоматическое распределение: этап по названию категории (пользователь всегда может изменить вручную)
export const guessStage = name => { const n = name.toLowerCase(); return getStages().find(s => n.includes(s.toLowerCase().slice(0, 4))) || null; };
