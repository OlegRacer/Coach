// Крепатура: рівень 1-10 на все тіло і (у режимі ведення) по зонах моделі. Локально першими, на сервер одразу (записи рідкі).
import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { dayStr } from './diary.js';
import { addDays, getEntries } from './workouts.js';

const KEY = 'sore:v1';
const SKIP = 'sore:skip';
const EV = 'sore-change';
// Зони = групи з muscles.json, які мають сенс для крепатури
export const ZONES = ['shoulders', 'chest', 'arms', 'abs', 'back', 'legs', 'calves'];

let cache = null;
const load = () => {
  if (cache) return cache;
  let c = null;
  try { c = JSON.parse(localStorage.getItem(KEY)); } catch { c = null; }
  cache = c && Array.isArray(c.list) ? { req: [], ...c } : { list: [], pulled: '', req: [] };
  return cache;
};
const persist = () => {
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EV));
};
export const soreList = () => load().list.slice().sort((a, b) => (a.day < b.day ? -1 : 1));
export const lastSore = () => { const l = soreList(); return l.length ? l[l.length - 1] : null; };

const readSkip = () => { try { return JSON.parse(localStorage.getItem(SKIP)) || []; } catch { return []; } };
export function skipSore(wd) {
  try { localStorage.setItem(SKIP, JSON.stringify([...readSkip(), wd].slice(-20))); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EV));
}

// Силове за день: є запис kind 's'
export const hadStrength = (day) => getEntries(day).some((e) => e.kind === 's');

// Чи пора питати: силове було 2-5 днів тому (останнє), після нього ще нема оцінки, учень не сховав картку.
export function pendingSore(today = dayStr()) {
  // Опитування від тренера (пуш): відкрите, поки учень не відповів або не сховав
  const reqs = (load().req || []).filter((r) => r >= addDays(today, -3)).sort().reverse();
  for (const r of reqs) {
    if (readSkip().includes('ask:' + r)) continue;
    if (load().list.some((x) => x.day >= r)) continue;
    return { wd: 'ask:' + r, ago: 0, ask: true };
  }
  for (let n = 2; n <= 5; n++) {
    const wd = addDays(today, -n);
    if (!hadStrength(wd)) continue;
    const done = load().list.some((x) => x.day >= addDays(wd, 1));
    if (done || readSkip().includes(wd)) return null;
    return { wd, ago: n };
  }
  return null;
}

export function saveSore(user, level, zones = {}, wd = null, day = dayStr(), fatigue = null) {
  const c = load();
  const z = {};
  ZONES.forEach((k) => { const n = Number(zones[k]); if (n >= 1 && n <= 10) z[k] = Math.round(n); });
  c.list = c.list.filter((x) => x.day !== day);
  const f = Number(fatigue) >= 1 && Number(fatigue) <= 10 ? Math.round(Number(fatigue)) : null;
  c.list.push({ day, level: Math.round(level), zones: z, wd, fatigue: f, d: 1 });
  persist();
  return pushSore(user);
}
export function removeSore(user, day) {
  const c = load();
  c.list = c.list.filter((x) => x.day !== day);
  persist();
  if (user) supabase.from('soreness_log').delete().eq('user_id', user.id).eq('day', day).then(() => {}, () => {});
}
let pushing = false;
export async function pushSore(user) {
  const c = load();
  if (!user || pushing) return false;
  const dirty = c.list.filter((x) => x.d);
  if (!dirty.length) return true;
  pushing = true;
  try {
    const { error } = await supabase.from('soreness_log').upsert(dirty.map((x) => ({ user_id: user.id, day: x.day, level: x.level, zones: x.zones || {}, wd: x.wd || null, ...(x.fatigue != null ? { fatigue: x.fatigue } : {}), updated_at: new Date().toISOString() })));
    if (error) return false;
    dirty.forEach((s) => { const x = c.list.find((y) => y.day === s.day); if (x && x.level === s.level && x.fatigue === s.fatigue && JSON.stringify(x.zones) === JSON.stringify(s.zones)) x.d = 0; });
    persist();
    return true;
  } catch { return false; } finally { pushing = false; }
}
// Підтягнути з сервера не частіше разу на добу (новий пристрій, пуш відкрив додаток)
export async function pullSore(user, force = false) {
  const c = load();
  if (!user) return;
  // Раз на добу; плюс не частіше разу на 2 хв, щоб одразу підхопити опитування, яке тренер надіслав пушем
  if (!force && c.pulled === dayStr() && Date.now() - (c.pulledAt || 0) < 2 * 60e3) { pushSore(user); return; }
  let q = await supabase.from('soreness_log').select('day,level,zones,wd,fatigue').eq('user_id', user.id).order('day', { ascending: false }).limit(60);
  if (q.error) q = await supabase.from('soreness_log').select('day,level,zones,wd').eq('user_id', user.id).order('day', { ascending: false }).limit(60);
  const { data, error } = q;
  if (error) return;
  const rq = await supabase.from('soreness_requests').select('day').eq('user_id', user.id).gte('day', addDays(dayStr(), -3));
  if (!rq.error) c.req = (rq.data || []).map((x) => x.day);
  c.pulledAt = Date.now();
  (data || []).forEach((r) => {
    const i = c.list.findIndex((x) => x.day === r.day);
    if (i < 0) c.list.push({ day: r.day, level: r.level, zones: r.zones || {}, wd: r.wd, fatigue: r.fatigue == null ? null : r.fatigue, d: 0 });
    else if (!c.list[i].d) Object.assign(c.list[i], { level: r.level, zones: r.zones || {}, wd: r.wd, fatigue: r.fatigue == null ? null : r.fatigue });
  });
  c.pulled = dayStr();
  persist();
  pushSore(user);
}

export function useSore() {
  const [n, set] = useState(0);
  useEffect(() => {
    const on = () => set((x) => x + 1);
    window.addEventListener(EV, on);
    window.addEventListener('work-change', on);
    return () => { window.removeEventListener(EV, on); window.removeEventListener('work-change', on); };
  }, []);
  return n;
}

// Колір за рівнем: зелений -> жовтий -> червоний
export const levelColor = (v) => `hsl(${Math.round(110 - (Math.max(1, Math.min(10, v)) - 1) * (110 / 9))}, 80%, 52%)`;
export const levelWord = (v) => (v < 4 ? 'low' : v < 8 ? 'mid' : 'high');
