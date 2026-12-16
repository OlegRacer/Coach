import { GROUPS, LEAVES } from './muscles.js';

// Зони тренувань: група (Ноги, Спина…) або конкретний м'яз (Сідниці, Біцепс…). Запис вправи: x.z = ['legs'] або ['glutes','quads'].
export const ZONE_COLORS = {
  chest: '#e58f6b', arms: '#e5c46b', shoulders: '#7fb5d6', abs: '#c08fd6', back: '#6fb08f', legs: '#a3c96f',
  calves: '#d98fa4', hands: '#b9a27f', feet: '#9fb0b8', other: '#98a09a'
};
export const OTHER = 'other';
const leafGroup = Object.fromEntries(LEAVES.map((l) => [l.id, l.group]));
const groupIds = new Set(GROUPS.map((g) => g.id));
export const groupOf = (id) => (groupIds.has(id) ? id : leafGroup[id] || '');
export const partsOf = (gid) => { const g = GROUPS.find((x) => x.id === gid); return g && g.parts ? g.parts.map((p) => p.id) : []; };

// Памʼять «назва власної вправи → зони»: щоб наступного разу зона вже стояла
const MEM = 'wk:zmap';
const readMem = () => { try { return JSON.parse(localStorage.getItem(MEM)) || {}; } catch { return {}; } };
const key = (n) => String(n || '').trim().toLowerCase();
export const memZones = (name) => readMem()[key(name)] || [];
export function rememberZones(name, ids) {
  if (!key(name)) return;
  try {
    const m = readMem();
    if (ids && ids.length) m[key(name)] = ids; else delete m[key(name)];
    const keys = Object.keys(m);
    if (keys.length > 300) delete m[keys[0]];
    localStorage.setItem(MEM, JSON.stringify(m));
  } catch { /* ignore */ }
}

// Зони вправи запису: власні (z), інакше з вправи бібліотеки, інакше з памʼяті за назвою
export function zonesOf(x, exerciseFn) {
  let ids = Array.isArray(x.z) ? x.z : null;
  if (!ids && x.id && exerciseFn) { const e = exerciseFn(x.id); if (e && Array.isArray(e.muscles)) ids = e.muscles; }
  if (!ids || !ids.length) ids = memZones(x.name);
  ids = (ids || []).filter((i) => groupOf(i));
  const groups = [...new Set(ids.map(groupOf))];
  const leaves = ids.filter((i) => !groupIds.has(i));
  return { ids, groups: groups.length ? groups : [OTHER], leaves, none: !ids.length };
}
// Чи підходить вправа під фільтр (група й, за потреби, конкретний м'яз)
export function matchZone(z, group, part) {
  if (!group) return true;
  if (!z.groups.includes(group)) return false;
  if (!part) return true;
  return z.leaves.includes(part) || (z.ids.includes(group) && !z.leaves.some((l) => groupOf(l) === group)); // «вся група» підходить під будь-який її м'яз
}
