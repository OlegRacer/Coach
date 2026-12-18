// Тренування: силові (підходи), активності (хвилини), кроки. Усе пишеться на телефоні, на сервер іде пачкою
// (раз на день і при згортанні). Рівні, налаштування й рівень учня беруться з бази не частіше разу на 12 годин.
import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { dayStr, uid } from './diary.js';

const KEY = 'work:v1';
const CFG = 'work:cfg';
export const EV = 'work-change';

export const DEFAULT_LEVELS = [
  { id: 'd0', title: { uk: 'Новачок', en: 'Beginner', 'zh-TW': '新手' }, emoji: '🪺', min_sets: 10, max_sets: 20 },
  { id: 'd1', title: { uk: 'Учень', en: 'Learner', 'zh-TW': '學員' }, emoji: '🐣', min_sets: 20, max_sets: 30 },
  { id: 'd2', title: { uk: 'Аматор', en: 'Amateur', 'zh-TW': '業餘' }, emoji: '🐥', min_sets: 30, max_sets: 45 },
  { id: 'd3', title: { uk: 'Просунутий', en: 'Advanced', 'zh-TW': '進階' }, emoji: '🐦‍⬛', min_sets: 45, max_sets: 65 },
  { id: 'd4', title: { uk: 'Експерт', en: 'Expert', 'zh-TW': '專家' }, emoji: '🦅', min_sets: 65, max_sets: 100 }
];
export const DEFAULT_SETTINGS = { act_goal: 150, steps_goal: 10000, rpe_warn: 8 };

let cache = null;
const blank = () => ({ days: {}, lastSync: '', lastPull: '' });
function load() {
  if (cache) return cache;
  try {
    const c = JSON.parse(localStorage.getItem(KEY));
    cache = c && typeof c === 'object' ? { ...blank(), ...c } : blank();
  } catch {
    cache = blank();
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
  return c.days[day] || (c.days[day] = { t: [], d: 0, rev: 0 });
};
const touch = (d) => {
  d.d = 1;
  d.rev = (d.rev || 0) + 1;
};

// ---------- розрахунок ----------
export const setsOf = (e) => (e.kind === 's' ? (e.n != null ? Number(e.n) || 0 : (e.ex || []).reduce((s, x) => s + (x.sets || []).filter((y) => !y.w).length, 0)) : 0);
export const minutesOf = (e) => (e.kind === 'a' ? (Number(e.min) || 0) * (e.int === 'h' ? 2 : 1) : 0);
export const allDays = () => Object.keys(load().days).filter((d) => load().days[d].t.length).sort();
export const getEntries = (day) => (load().days[day] ? load().days[day].t : []);
export const addDays = (day, n) => {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return dayStr(d);
};
export const lastDays = (n = 7, end = dayStr()) => Array.from({ length: n }, (_, i) => addDays(end, i - (n - 1)));
// Тоннаж (повтори × кг) робочих підходів силових записів. Розминка (W) і вправи без ваги не рахуються.
export const volOfSets = (sets) => (sets || []).filter((y) => !y.w).reduce((b, y) => b + (Number(y.r) || 0) * (Number(y.kg) || 0), 0);
export const volOfDay = (day) => getEntries(day).reduce((s, e) => (e.kind === 's' ? s + (e.ex || []).reduce((a, x) => a + volOfSets(x.sets), 0) : s), 0);
// Тоннаж за останні 7 днів і за 7 днів перед ними
export const weekVol = (end = dayStr()) => ({
  cur: lastDays(7, end).reduce((s, d) => s + volOfDay(d), 0),
  prev: lastDays(7, addDays(end, -7)).reduce((s, d) => s + volOfDay(d), 0),
});

// Підсумок за 7 днів (разом із сьогодні); src — власні записи або вже завантажені чужі {day:[entries]}
export function totals(src, end = dayStr()) {
  const get = typeof src === 'function' ? src : (day) => (src && src[day]) || [];
  let sets = 0, min = 0, stepSum = 0, stepDays = 0, rpeSum = 0, rpeN = 0, strDays = 0;
  lastDays(7, end).forEach((day) => {
    const list = get(day);
    let ds = 0, steps = null;
    list.forEach((e) => {
      ds += setsOf(e);
      min += minutesOf(e);
      if (e.kind === 'k') steps = Number(e.n) || 0;
      if ((e.kind === 's' || e.kind === 'a') && e.rpe) { rpeSum += e.rpe; rpeN += 1; }
    });
    sets += ds;
    if (ds > 0) strDays += 1;
    if (steps != null) { stepSum += steps; stepDays += 1; }
  });
  return { sets, min, steps: stepDays ? Math.round(stepSum / stepDays) : 0, rpe: rpeN ? Math.round((rpeSum / rpeN) * 10) / 10 : 0, rpeSum, rpeN, strDays };
}
export const myTotals = (end) => totals(getEntries, end);
export const todaySteps = () => {
  const k = getEntries(dayStr()).filter((e) => e.kind === 'k');
  return k.length ? Number(k[k.length - 1].n) || 0 : 0;
};

// ---------- запис ----------
export function addEntry(day, e) {
  const d = dayOf(day);
  d.t.push({ id: uid(), ts: new Date().toISOString(), ...e });
  touch(d);
  persist();
}
export function updateEntry(day, id, patch) {
  const d = dayOf(day);
  d.t = d.t.map((e) => (e.id === id ? { ...e, ...patch } : e));
  touch(d);
  persist();
}
export function removeEntry(day, id) {
  const d = dayOf(day);
  const gone = d.t.find((e) => e.id === id);
  d.t = d.t.filter((e) => e.id !== id && !(gone && gone.key && e.of === gone.key)); // разом зі службовою позначкою крепатури
  touch(d);
  persist();
}
export function setSteps(day, n) {
  const d = dayOf(day);
  d.t = d.t.filter((e) => e.kind !== 'k');
  if (n > 0) d.t.push({ id: uid(), ts: new Date().toISOString(), kind: 'k', n: Math.round(n) });
  touch(d);
  persist();
}
// Скільки разів уже зараховано заняття з розкладу (ключ слот+дата) і відхилені
export const credited = (day, key) => getEntries(day).some((e) => e.key === key);
const SKIP = 'work:skip';
export const skipped = (key) => { try { return (JSON.parse(localStorage.getItem(SKIP)) || []).includes(key); } catch { return false; } };
export function skip(key) {
  try {
    const l = (JSON.parse(localStorage.getItem(SKIP)) || []).slice(-60);
    localStorage.setItem(SKIP, JSON.stringify([...l, key]));
  } catch { /* ignore */ }
  window.dispatchEvent(new Event(EV));
}
// Останні назви вправ і активностей (швидкий вибір)
export function recentNames(kind) {
  const c = load();
  const seen = new Map();
  Object.keys(c.days).sort().reverse().forEach((day) => {
    c.days[day].t.forEach((e) => {
      if (kind === 's') (e.ex || []).forEach((x) => { if (x.name && !x.id && !seen.has(x.name)) seen.set(x.name, 1); });
      else if (e.kind === 'a' && e.name && !e.src && !seen.has(e.name)) seen.set(e.name, 1);
    });
  });
  return [...seen.keys()].slice(0, 12);
}
export function lastSetOf(name, id) {
  const c = load();
  for (const day of Object.keys(c.days).sort().reverse()) {
    for (const e of c.days[day].t.slice().reverse()) {
      const x = (e.ex || []).find((y) => (id ? y.id === id : y.name === name));
      if (x && x.sets && x.sets.length) return x.sets.filter((s) => !s.w).slice(-1)[0] || x.sets[x.sets.length - 1];
    }
  }
  return null;
}

// ---------- сервер ----------
let syncing = false;
export async function syncWorkouts(user) {
  const c = load();
  if (!user || syncing) return false;
  const dirty = Object.entries(c.days).filter(([, v]) => v.d);
  if (!dirty.length) return false;
  syncing = true;
  try {
    const revs = dirty.map(([day, v]) => [day, v.rev]);
    const r = await supabase.from('workout_log').upsert(dirty.map(([day, v]) => ({ user_id: user.id, day, train: v.t, updated_at: new Date().toISOString() })));
    if (r.error) return false;
    revs.forEach(([day, rev]) => { const v = c.days[day]; if (v && v.rev === rev) v.d = 0; });
    persist(false);
    return true;
  } catch {
    return false;
  } finally {
    syncing = false;
  }
}
export async function pullWorkouts(user, from, to) {
  if (!user) return;
  const c = load();
  try {
    const r = await supabase.from('workout_log').select('day,train').eq('user_id', user.id).gte('day', from).lte('day', to);
    if (r.error) return;
    (r.data || []).forEach((row) => {
      const rt = Array.isArray(row.train) ? row.train : [];
      const loc = c.days[row.day];
      if (loc && loc.d) rt.forEach((e) => { if (!loc.t.some((x) => x.id === e.id)) loc.t.push(e); });
      else c.days[row.day] = { t: rt, d: 0, rev: 0 };
    });
    persist();
  } catch { /* ignore */ }
}
export async function workoutMaintenance(user) {
  const c = load();
  const today = dayStr();
  if (c.lastPull === today) return;
  const cut = addDays(today, -365);
  Object.keys(c.days).forEach((k) => { if (k < cut && !c.days[k].d) delete c.days[k]; });
  c.lastPull = today;
  persist(false);
  if (!user) return;
  await syncWorkouts(user);
  await pullWorkouts(user, addDays(today, -62), today);
}

// ---------- налаштування (рівні, цілі, рівень учня) ----------
const readCfg = (u) => { try { return JSON.parse(localStorage.getItem(CFG + ':' + u)); } catch { return null; } };
export async function refreshCfg(user, force = false) {
  if (!user) return;
  const cur = readCfg(user.id);
  if (!force && cur && Date.now() - cur.ts < 12 * 3600e3) return;
  try {
    const [lv, st, pr, co] = await Promise.all([
      supabase.from('training_levels').select('*').order('position').order('created_at'),
      supabase.from('training_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('training_profile').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('coaching_access').select('expires_at').eq('student_id', user.id).maybeSingle()
    ]);
    if (lv.error) return;
    const next = {
      ts: Date.now(),
      levels: lv.data && lv.data.length ? lv.data : null,
      settings: st.data || null,
      profile: pr.data ? { level_id: pr.data.level_id, set_by: pr.data.set_by } : null,
      coachUntil: co.data ? co.data.expires_at : null
    };
    localStorage.setItem(CFG + ':' + user.id, JSON.stringify(next));
    window.dispatchEvent(new Event(EV));
  } catch { /* ignore */ }
}
export async function chooseLevel(user, levelId) {
  if (!user) return;
  const cur = readCfg(user.id) || { ts: 0 };
  localStorage.setItem(CFG + ':' + user.id, JSON.stringify({ ...cur, profile: { level_id: levelId, set_by: 'student' } }));
  window.dispatchEvent(new Event(EV));
  await supabase.from('training_profile').upsert({ user_id: user.id, level_id: String(levelId).startsWith('d') ? null : levelId, set_by: 'student', updated_at: new Date().toISOString() }).then(() => {}, () => {});
}
export function useTraining(user) {
  const [n, set] = useState(0);
  useEffect(() => {
    const on = () => set((x) => x + 1);
    window.addEventListener(EV, on);
    return () => window.removeEventListener(EV, on);
  }, []);
  useEffect(() => { refreshCfg(user); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  const cfg = (user && readCfg(user.id)) || {};
  const levels = cfg.levels || DEFAULT_LEVELS;
  const settings = { ...DEFAULT_SETTINGS, ...(cfg.settings || {}) };
  const chosenId = cfg.profile ? cfg.profile.level_id : null;
  const level = levels.find((l) => l.id === chosenId) || levels[0];
  const coachOn = !!cfg.coachUntil && new Date(cfg.coachUntil).getTime() > Date.now();
  let rpeOn = coachOn;
  try { rpeOn = coachOn || localStorage.getItem('work:rpe') === '1'; } catch { /* ignore */ }
  return { tick: n, levels, settings, level, chosen: !!(cfg.profile && cfg.profile.level_id), setBy: cfg.profile ? cfg.profile.set_by : '', coachOn, rpeOn };
}
// Попередження: обсяг понад коридор рівня або висока середня втома
export function warnings(tot, level, settings, rpeOn) {
  return { over: tot.sets > level.max_sets, tired: !!rpeOn && tot.rpe >= Number(settings.rpe_warn || 8) };
}

export const lvName = (l, locale) => (l && l.title ? l.title[locale] || l.title.uk || Object.values(l.title)[0] || '' : '');
// Короткий опис запису для списків
export function entryText(e, t) {
  if (e.src === 'mark') return '';
  if (e.kind === 's') return `${e.name || (e.ex || []).map((x) => x.name).join(', ') || t('wk.tabS')}${e.src === 'group' && !setsOf(e) ? ' · ' + t('wk.tabG') : ` · ${setsOf(e)} ${t('wk.sets')}`}`;
  if (e.kind === 'a') return `${e.name} · ${e.min} ${t('wk.min')}${e.int === 'h' ? ' ×2' : ''}`;
  return `${t('wk.steps')} · ${e.n}`;
}
