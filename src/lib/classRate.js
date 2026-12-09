// Оцінка втоми після класу з розкладу (пуш): 0 = не ходив (калорії не додаються), 1-10 = ходив, клас іде в журнал.
import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { dayStr } from './diary.js';
import { addEntry, credited } from './workouts.js';

const EV = 'rate-change';
const SKIP = 'rate:skip';
let list = [];
let at = 0;
const emit = () => window.dispatchEvent(new Event(EV));
const skips = () => { try { return JSON.parse(localStorage.getItem(SKIP)) || []; } catch { return []; } };
export const rkey = (r) => `${r.slot_id}:${r.day}`;

export const pendingRate = () => list.find((r) => !skips().includes(rkey(r))) || null;
export function skipRate(r) {
  try { localStorage.setItem(SKIP, JSON.stringify([...skips(), rkey(r)].slice(-40))); } catch { /* ignore */ }
  emit();
}

// Не частіше разу на 2 хв: беремо відкриті запити за вчора й сьогодні
export async function pullRate(user, force = false) {
  if (!user) return;
  if (!force && Date.now() - at < 2 * 60e3) return;
  at = Date.now();
  const from = new Date(Date.now() - 36 * 3600e3);
  const { data, error } = await supabase.from('class_rate_requests').select('slot_id,day,name,min,met').eq('user_id', user.id).is('answered_at', null).gte('day', dayStr(from)).order('day').limit(10);
  if (error) return; // таблиці ще нема (SQL не запущено)
  list = data || [];
  emit();
}

export async function answerRate(user, r, n) {
  if (n > 0 && !credited(r.day, rkey(r))) {
    addEntry(r.day, { kind: 'a', name: r.name, min: Number(r.min) || 60, met: Number(r.met) || 4, key: rkey(r), src: 'group', rpe: n });
  }
  list = list.filter((x) => rkey(x) !== rkey(r));
  emit();
  if (user) await supabase.from('class_rate_requests').update({ answered_at: new Date().toISOString(), rate: n }).eq('user_id', user.id).eq('slot_id', r.slot_id).eq('day', r.day);
}

export function useRate() {
  const [, set] = useState(0);
  useEffect(() => {
    const on = () => set((x) => x + 1);
    window.addEventListener(EV, on);
    return () => window.removeEventListener(EV, on);
  }, []);
}
