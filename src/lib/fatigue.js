import { useEffect, useState } from 'react';
import { dayStr } from './diary.js';

// Втома, яку учень поставив сам (плитка «Втома» у віджеті): {day: 1..10}. Зберігається на телефоні.
const KEY = 'work:fatigue';
const EV = 'fatigue-change';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const fatigueOn = (day = dayStr()) => Number(read()[day]) || 0;
export function setFatigue(n, day = dayStr()) {
  const m = read();
  if (n >= 1 && n <= 10) m[day] = Math.round(n); else delete m[day];
  const keys = Object.keys(m).sort().slice(-60);
  const out = {};
  keys.forEach((k) => { out[k] = m[k]; });
  try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EV));
}
export function useFatigue() {
  const [, set] = useState(0);
  useEffect(() => {
    const on = () => set((x) => x + 1);
    window.addEventListener(EV, on);
    return () => window.removeEventListener(EV, on);
  }, []);
  return fatigueOn();
}
