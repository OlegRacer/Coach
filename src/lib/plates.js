// Мій посуд (діаметр у см) для камери їжі + запам'ятовування поправок порції. Усе локально на телефоні.
import { useEffect, useState } from 'react';

const KEY = 'plates:v1';
const EV = 'plates-change';
export const CARD = { w: 85.6, h: 54 }; // банківська картка, мм

const read = () => {
  try {
    const j = JSON.parse(localStorage.getItem(KEY));
    if (j && Array.isArray(j.list)) return j;
  } catch { /* ignore */ }
  return { list: [], def: '', card: true };
};
const write = (s) => {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EV));
};
export const getPlates = () => read();
export function usePlates() {
  const [s, set] = useState(read);
  useEffect(() => {
    const on = () => set(read());
    window.addEventListener(EV, on);
    return () => window.removeEventListener(EV, on);
  }, []);
  return s;
}
export function savePlate({ id, name, cm }) {
  const s = read();
  const d = Math.round(Math.max(8, Math.min(50, Number(String(cm).replace(',', '.')) || 0)) * 2) / 2;
  const nm = String(name || '').trim().slice(0, 30) || (s.list.length ? 'Посуд ' + (s.list.length + 1) : 'Тарілка');
  if (!d) return null;
  let nid = id;
  if (id) s.list = s.list.map((p) => (p.id === id ? { ...p, name: nm, cm: d } : p));
  else {
    nid = null;
    const p = { id: Math.random().toString(36).slice(2, 9), name: nm, cm: d, adj: { n: 0, s: 0 } };
    s.list.push(p);
    if (!s.def) s.def = p.id;
    nid = p.id;
  }
  write(s);
  return nid;
}
export function removePlate(id) {
  const s = read();
  s.list = s.list.filter((p) => p.id !== id);
  if (s.def === id) s.def = s.list[0] ? s.list[0].id : '';
  write(s);
}
export function setDefaultPlate(id) { const s = read(); s.def = id; write(s); }
export function setUseCard(v) { const s = read(); s.card = !!v; write(s); }
// Поправка учня (коефіцієнт 0.5–1.5) для посуду: лишаємо ковзне середнє в логарифмах
export function noteAdjust(id, k) {
  const s = read();
  const p = s.list.find((x) => x.id === id);
  if (!p || !(k > 0.4 && k < 2)) return;
  const a = p.adj || { n: 0, s: 0 };
  p.adj = { n: Math.min(10, a.n + 1), s: (a.n >= 10 ? a.s * 0.9 : a.s) + Math.log(k) };
  write(s);
}
// Підказка для ШІ: «зазвичай коригує на +X%» (від 3 поправок і від 7%)
export function adjustHint(p) {
  const a = p && p.adj;
  if (!a || a.n < 3) return 0;
  const k = Math.exp(a.s / Math.min(a.n, 10));
  return Math.abs(k - 1) >= 0.07 ? Math.round((k - 1) * 100) : 0;
}
