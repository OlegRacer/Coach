import { useEffect, useState } from 'react';
import { dayStr } from './diary.js';
import { lastDays } from './workouts.js';
import { soreList } from './soreness.js';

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

// Середня втома за 7 днів: оцінки після занять і тренувань (tot.rpeSum/rpeN із totals), оцінки з плитки і втома з опитування крепатури.
export function weekFatigue(tot) {
  const days = new Set(lastDays(7));
  let sum = (tot && tot.rpeSum) || 0;
  let n = (tot && tot.rpeN) || 0;
  const m = read();
  Object.keys(m).forEach((d) => { if (days.has(d)) { sum += Number(m[d]) || 0; n += 1; } });
  soreList().forEach((x) => { if (days.has(x.day) && Number(x.fatigue) > 0) { sum += Number(x.fatigue); n += 1; } });
  return n ? Math.round((sum / n) * 10) / 10 : 0;
}
