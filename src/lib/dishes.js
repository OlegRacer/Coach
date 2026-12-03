// «Мої страви»: база страв лише в телефоні (localStorage), на сервер не синхронізується.
import { useEffect, useState } from 'react';

const KEY = 'dishes:v1';
const MAX = 80;

export function listDishes() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
function write(a) {
  try { localStorage.setItem(KEY, JSON.stringify(a.slice(0, MAX))); } catch { /* ignore */ }
  window.dispatchEvent(new Event('dishes-change'));
}
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

export function findDish(name) {
  return listDishes().find((d) => same(d.name, name));
}
// Зберегти (або оновити за назвою). dish: { name, kcal, p, f, c, drink?, ml? }
export function saveDish(dish) {
  const a = listDishes().filter((d) => !same(d.name, dish.name));
  write([{ ...dish, name: dish.name.trim(), id: 'd' + Date.now().toString(36), ts: Date.now() }, ...a]);
}
export function removeDish(id) {
  write(listDishes().filter((d) => d.id !== id));
}
export function touchDish(name) {
  const a = listDishes();
  const d = a.find((x) => same(x.name, name));
  if (d) write([{ ...d, ts: Date.now() }, ...a.filter((x) => x !== d)]);
}
export function useDishes() {
  const [v, setV] = useState(listDishes);
  useEffect(() => {
    const on = () => setV(listDishes());
    window.addEventListener('dishes-change', on);
    return () => window.removeEventListener('dishes-change', on);
  }, []);
  return v;
}
