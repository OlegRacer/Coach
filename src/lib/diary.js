// Щоденник: вода, їжа, вага. Усе пишеться локально (один сховок), на сервер іде пачкою:
// раз на день (при першому відкритті), коли застосунок згортається і є зміни. Зберігаємо рік.
import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';

const KEY = 'diary:v1';
export const EV = 'diary-change';
export const dayStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const uid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'e' + Date.now() + Math.random().toString(16).slice(2));
const yearAgo = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 1);
  return dayStr(d);
};

let cache = null;
const blank = () => ({ days: {}, weights: [], lastSync: '', lastPull: '', pulled: {}, mig: 0 });

function migrate(c) {
  // перенесення старих локальних даних води (дні водою + журнал напоїв)
  try {
    const old = JSON.parse(localStorage.getItem('water:entries'));
    if (Array.isArray(old)) {
      old.forEach((e) => {
        if (!e || !e.day || !e.id) return;
        const d = c.days[e.day] || (c.days[e.day] = { w: [], f: [], d: 1, rev: 1 });
        if (!d.w.some((x) => x.id === e.id)) d.w.push({ id: e.id, ts: e.ts, drink: e.drink || 'water', raw_ml: e.raw_ml, ml: e.ml });
      });
    }
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      const m = k && /^water:(\d{4}-\d{2}-\d{2})$/.exec(k);
      if (!m) continue;
      const total = Number(localStorage.getItem(k)) || 0;
      const d = c.days[m[1]] || (c.days[m[1]] = { w: [], f: [], d: 1, rev: 1 });
      const have = d.w.reduce((s, x) => s + x.ml, 0);
      if (total > have) d.w.push({ id: uid(), ts: m[1] + 'T12:00:00.000Z', drink: 'water', raw_ml: total - have, ml: total - have });
    }
  } catch {
    /* ignore */
  }
  c.mig = 1;
}

function load() {
  if (cache) return cache;
  let c = null;
  try {
    c = JSON.parse(localStorage.getItem(KEY));
  } catch {
    c = null;
  }
  cache = c && typeof c === 'object' ? { ...blank(), ...c } : blank();
  if (!cache.mig) {
    migrate(cache);
    persist(false);
  }
  return cache;
}
function persist(notify = true) {
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* ignore */
  }
  if (notify) window.dispatchEvent(new Event(EV));
}
const dayOf = (day) => {
  const c = load();
  return c.days[day] || (c.days[day] = { w: [], f: [], d: 0, rev: 0 });
};
const touch = (d) => {
  d.d = 1;
  d.rev = (d.rev || 0) + 1;
};

// ---------- читання ----------
export const getDay = (day) => {
  const d = load().days[day];
  return d ? { w: d.w, f: d.f } : { w: [], f: [] };
};
export const waterMl = (day) => Math.max(0, getDay(day).w.reduce((s, e) => s + e.ml, 0));
export const foodTotals = (day) => getDay(day).f.reduce((s, e) => ({ kcal: s.kcal + e.kcal, p: s.p + e.p, f: s.f + e.f, c: s.c + e.c }), { kcal: 0, p: 0, f: 0, c: 0 });
export const weights = () => load().weights.slice().sort((a, b) => (a.day < b.day ? -1 : 1));
export const lastWeight = () => {
  const w = weights();
  return w.length ? w[w.length - 1] : null;
};
export const daysSinceWeight = () => {
  const w = lastWeight();
  return w ? Math.round((new Date(dayStr()) - new Date(w.day)) / 86400000) : Infinity;
};

// ---------- запис ----------
export function addWater({ day = dayStr(), drink = 'water', raw_ml, ml }) {
  const d = dayOf(day);
  const total = d.w.reduce((s, e) => s + e.ml, 0);
  const real = Math.max(-total, Math.min(10000 - total, ml));
  if (!real) return;
  d.w.push({ id: uid(), ts: new Date().toISOString(), drink, raw_ml: raw_ml == null ? Math.abs(ml) : raw_ml, ml: real });
  touch(d);
  persist();
}
export function removeWater(day, id) {
  const d = dayOf(day);
  d.w = d.w.filter((e) => e.id !== id);
  touch(d);
  persist();
}
export function addFood({ day = dayStr(), name = '', kcal, p = 0, f = 0, c = 0, fib = null, nv = 0 }) {
  const d = dayOf(day);
  d.f.push({
    id: uid(), ts: new Date().toISOString(), name, kcal: Math.round(kcal) || 0, p: Math.round(p) || 0, f: Math.round(f) || 0, c: Math.round(c) || 0,
    ...(fib != null && Number.isFinite(Number(fib)) ? { fib: Math.round(Number(fib) * 10) / 10 } : {}),
    ...(nv >= 1 && nv <= 3 ? { nv } : {})
  });
  touch(d);
  persist();
}
export function removeFood(day, id) {
  const d = dayOf(day);
  d.f = d.f.filter((e) => e.id !== id);
  touch(d);
  persist();
}
export function addWeight(kg, day = dayStr()) {
  const c = load();
  c.weights = c.weights.filter((x) => x.day !== day);
  c.weights.push({ day, kg, d: 1 });
  persist();
}

// ---------- сервер ----------
const rowOf = (user, day, v) => ({
  user_id: user.id,
  day,
  water: v.w,
  food: v.f,
  water_ml: Math.max(0, v.w.reduce((s, e) => s + e.ml, 0)),
  kcal: v.f.reduce((s, e) => s + e.kcal, 0),
  protein: v.f.reduce((s, e) => s + e.p, 0),
  fat: v.f.reduce((s, e) => s + e.f, 0),
  carbs: v.f.reduce((s, e) => s + e.c, 0),
  updated_at: new Date().toISOString()
});

let syncing = false;
// Відправка змін (один пакетний запит на таблицю). Повертає true, якщо щось відправлено.
export async function syncDiary(user) {
  const c = load();
  if (!user || syncing) return false;
  const dirty = Object.entries(c.days).filter(([, v]) => v.d);
  const dw = c.weights.filter((x) => x.d);
  if (!dirty.length && !dw.length) return false;
  syncing = true;
  try {
    const revs = dirty.map(([day, v]) => [day, v.rev]);
    if (dirty.length) {
      const r = await supabase.from('daily_log').upsert(dirty.map(([day, v]) => rowOf(user, day, v)));
      if (r.error) return false;
    }
    const wsent = dw.map((x) => ({ ...x }));
    if (dw.length) {
      const r = await supabase.from('weight_log').upsert(dw.map((x) => ({ user_id: user.id, day: x.day, kg: x.kg })));
      if (r.error) return false;
    }
    revs.forEach(([day, rev]) => {
      const v = c.days[day];
      if (v && v.rev === rev) v.d = 0;
    });
    c.weights.forEach((x) => {
      if (wsent.some((s) => s.day === x.day && s.kg === x.kg)) x.d = 0;
    });
    c.lastSync = dayStr();
    persist(false);
    return true;
  } catch {
    return false;
  } finally {
    syncing = false;
  }
}

// Завантаження з сервера діапазону днів (нова оселя пристрою, перегляд старого місяця). Незбережені локальні зміни не втрачаються.
export async function pullRange(user, from, to) {
  if (!user) return;
  const c = load();
  try {
    const [a, b] = await Promise.all([
      supabase.from('daily_log').select('day,water,food').eq('user_id', user.id).gte('day', from).lte('day', to),
      supabase.from('weight_log').select('day,kg').eq('user_id', user.id).gte('day', from).lte('day', to)
    ]);
    if (a.error || b.error) return;
    (a.data || []).forEach((r) => {
      const loc = c.days[r.day];
      const rw = Array.isArray(r.water) ? r.water : [];
      const rf = Array.isArray(r.food) ? r.food : [];
      if (loc && loc.d) {
        rw.forEach((e) => { if (!loc.w.some((x) => x.id === e.id)) loc.w.push(e); });
        rf.forEach((e) => { if (!loc.f.some((x) => x.id === e.id)) loc.f.push(e); });
      } else {
        c.days[r.day] = { w: rw, f: rf, d: 0, rev: 0 };
      }
    });
    (b.data || []).forEach((r) => {
      const i = c.weights.findIndex((x) => x.day === r.day);
      if (i < 0) c.weights.push({ day: r.day, kg: Number(r.kg), d: 0 });
      else if (!c.weights[i].d) c.weights[i].kg = Number(r.kg);
    });
    persist();
  } catch {
    /* ignore */
  }
}

// Місяць для календаря: старі місяці вантажимо один раз, поточний і попередній — разом із щоденним оновленням
export async function ensureMonth(user, y, m) {
  const c = load();
  const key = `${y}-${String(m + 1).padStart(2, '0')}`;
  const now = new Date();
  const cur = y === now.getFullYear() && m === now.getMonth();
  if (!user || cur || c.pulled[key]) return;
  c.pulled[key] = 1;
  persist(false);
  const last = new Date(y, m + 1, 0).getDate();
  await pullRange(user, key + '-01', `${key}-${String(last).padStart(2, '0')}`);
}

// Щоденне обслуговування: оновити останні 2 місяці з сервера і прибрати все, що старіше року
export async function dailyMaintenance(user) {
  const c = load();
  const today = dayStr();
  if (c.lastPull === today) return;
  const cut = yearAgo();
  Object.keys(c.days).forEach((k) => { if (k < cut && !c.days[k].d) delete c.days[k]; });
  c.weights = c.weights.filter((x) => x.day >= cut || x.d);
  c.lastPull = today;
  persist(false);
  if (!user) return;
  const from = new Date();
  from.setDate(from.getDate() - 62);
  await syncDiary(user);
  await pullRange(user, dayStr(from), today);
  supabase.from('daily_log').delete().eq('user_id', user.id).lt('day', cut).then(() => {}, () => {});
}

export function useDiaryTick() {
  const [n, set] = useState(0);
  useEffect(() => {
    const on = () => set((x) => x + 1);
    window.addEventListener(EV, on);
    return () => window.removeEventListener(EV, on);
  }, []);
  return n;
}
