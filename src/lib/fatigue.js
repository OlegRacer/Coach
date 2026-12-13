import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { dayStr } from './diary.js';
import { lastDays } from './workouts.js';
import { soreList } from './soreness.js';

// Втома, яку учень поставив сам (плитка «Втома» у віджеті): {day: 1..10}. Зберігається на телефоні і синхронізується з сервером (fatigue_log).
const KEY = 'work:fatigue';
const EV = 'fatigue-change';
const DKEY = 'work:fatigue:dirty';
const MKEY = 'work:fatigue:migrated';
const readD = () => { try { return JSON.parse(localStorage.getItem(DKEY)) || {}; } catch { return {}; } };
const writeD = (d) => { try { localStorage.setItem(DKEY, JSON.stringify(d)); } catch { /* ignore */ } };
const mark = (day) => { const d = readD(); d[day] = 1; writeD(d); };
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const fatigueOn = (day = dayStr()) => Number(read()[day]) || 0;
export function setFatigue(n, day = dayStr()) {
  const m = read();
  if (n >= 1 && n <= 10) m[day] = Math.round(n); else delete m[day];
  const keys = Object.keys(m).sort().slice(-60);
  const out = {};
  keys.forEach((k) => { out[k] = m[k]; });
  try { localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* ignore */ }
  mark(day);
  window.dispatchEvent(new Event(EV));
  syncFatigue();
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

// Синхронізація з сервером (таблиця fatigue_log): спершу відправляє зміни, потім підтягує оцінки з інших пристроїв.
// Без інтернету зміни чекають у черзі й підуть при наступній синхронізації.
let busy = false;
let again = false;
export async function syncFatigue(uid) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (busy) { again = true; return; }
  busy = true;
  try {
    if (!uid) {
      const { data } = await supabase.auth.getSession();
      uid = data && data.session ? data.session.user.id : null;
    }
    if (!uid) return;
    let m = read();
    // Оцінки, поставлені до цієї версії, лише на телефоні: один раз відправляємо їх на сервер
    try {
      if (!localStorage.getItem(MKEY)) {
        const d = readD();
        Object.keys(m).forEach((k) => { d[k] = 1; });
        writeD(d);
        localStorage.setItem(MKEY, '1');
      }
    } catch { /* ignore */ }
    const dirty = readD();
    for (const day of Object.keys(dirty)) {
      const v = Number(m[day]) || 0;
      const r = v
        ? await supabase.from('fatigue_log').upsert({ user_id: uid, day, value: v, updated_at: new Date().toISOString() })
        : await supabase.from('fatigue_log').delete().eq('user_id', uid).eq('day', day);
      if (!r.error) delete dirty[day];
    }
    writeD(dirty);
    const { data, error } = await supabase.from('fatigue_log').select('day,value').eq('user_id', uid).order('day', { ascending: false }).limit(60);
    if (error) return;
    m = read();
    const server = {};
    (data || []).forEach((r) => { server[r.day] = r.value; });
    Object.keys(server).forEach((d) => { if (!dirty[d]) m[d] = server[d]; });
    try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* ignore */ }
    window.dispatchEvent(new Event(EV));
  } finally {
    busy = false;
    if (again) { again = false; syncFatigue(uid); }
  }
}
