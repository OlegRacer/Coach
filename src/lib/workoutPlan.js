import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase.js';

// Готове тренування: { v:1, items:[{ k, id?, n, mode:'reps'|'time', sets, reps, kg, sec, rest, link, note }] }
// link=true: вправа в суперсеті з наступною (без відпочинку між ними, відпочинок після кола).
export const newKey = () => Math.random().toString(36).slice(2, 8);
const int = (v, d, lo, hi) => { const n = Math.round(Number(String(v).replace(',', '.'))); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const dec = (v) => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) && n > 0 ? Math.min(999, Math.round(n * 10) / 10) : 0; };

// Контроль темпу: фази d(вниз) u(вгору) p(пауза внизу) h(утримання вгорі) i(вдих) e(видих), секунди 1..30.
export const TEMPO_KEYS = ['d', 'u', 'p', 'h', 'i', 'e'];
export const normPhases = (a) => (Array.isArray(a) ? a : [])
  .map((f) => ({ k: TEMPO_KEYS.includes(f && f.k) ? f.k : 'd', s: int(f && f.s, 2, 1, 30) }))
  .slice(0, 6);
export const tempoLen = (ph) => (ph || []).reduce((a, f) => a + f.s, 0);
// фази для підходу si (0-based): окремі для підходу чи спільні
export const tempoOf = (it, si) => {
  const per = it && Array.isArray(it.tps) ? it.tps[si] : null;
  const ph = per && per.length ? per : it && it.tp;
  return ph && ph.length ? ph : null;
};

export const normItem = (x = {}) => ({
  k: x.k || newKey(),
  ...(x.id ? { id: x.id } : {}),
  n: String(x.n || '').slice(0, 80),
  mode: x.mode === 'time' ? 'time' : 'reps',
  sets: int(x.sets, 3, 1, 12),
  reps: int(x.reps, 10, 1, 100),
  kg: dec(x.kg),
  sec: int(x.sec, 45, 5, 3600),
  rest: int(x.rest, 45, 0, 600),
  link: !!x.link,
  note: String(x.note || '').slice(0, 200),
  ...(normPhases(x.tp).length ? { tp: normPhases(x.tp) } : {}),
  ...(Array.isArray(x.tps) && x.tps.some((a) => normPhases(a).length) ? { tps: x.tps.slice(0, 12).map(normPhases) } : {}),
  ...(x.sd ? { sd: true } : {})
});
export const normWorkout = (w) => {
  const items = (w && Array.isArray(w.items) ? w.items : []).map(normItem);
  if (items.length) items[items.length - 1].link = false;
  return { v: 1, items };
};
export const hasItems = (w) => !!w && Array.isArray(w.items) && w.items.length > 0;

// Кроки плеєра: одна вправа або суперсет (кілька вправ підряд, кола).
export function stepsOf(items) {
  const out = [];
  for (let i = 0; i < items.length; i++) {
    const grp = [items[i]];
    while (items[i].link && items[i + 1]) { i++; grp.push(items[i]); }
    if (grp.length > 1) out.push({ type: 'group', key: grp[0].k, items: grp, sets: grp[0].sets, rest: grp[grp.length - 1].rest });
    else {
      const it = grp[0];
      const sides = !!it.sd;
      // сторони: кожна сторона — окремий підхід (Л1, П1, Л2, П2…)
      out.push({ type: 'single', key: it.k, item: it, sets: sides ? it.sets * 2 : it.sets, rest: it.rest, ...(sides ? { sides: true } : {}) });
    }
  }
  return out;
}
// Орієнтовна тривалість, хв: підхід ≈ 40 с (чи задані секунди) + відпочинок.
export function estMin(items) {
  let s = 0;
  stepsOf(items).forEach((st) => {
    const list = st.type === 'group' ? st.items : [st.item];
    for (let r = 0; r < st.sets; r++) { list.forEach((it) => { s += it.mode === 'time' ? it.sec : 40; }); s += st.rest; }
  });
  return Math.max(1, Math.round(s / 60));
}

// ---------- тренування тренера в розділах (читаємо лише те, що відкрито: фільтрує сервер) ----------
export function useSectionWorkouts(uid) {
  const key = 'swk:v1:' + (uid || 'guest');
  const [map, setMap] = useState(() => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } });
  const load = useCallback(async () => {
    if (!uid || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    const { data, error } = await supabase.from('section_workouts').select('section_id, workout');
    if (error || !data) return;
    const m = {};
    data.forEach((r) => { m[r.section_id] = normWorkout(r.workout); });
    setMap(m);
    try { localStorage.setItem(key, JSON.stringify(m)); } catch { /* ignore */ }
  }, [uid, key]);
  useEffect(() => { setMap((() => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } })()); load(); }, [key, load]);
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [load]);
  return { map, reload: load };
}

// ---------- власні тренування учня ----------
export function useMyWorkouts(uid) {
  const key = 'mwk:v1:' + (uid || 'guest');
  const read = () => { try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; } };
  const [list, setList] = useState(read);
  const keep = (l) => { setList(l); try { localStorage.setItem(key, JSON.stringify(l)); } catch { /* ignore */ } };
  const load = useCallback(async () => {
    if (!uid || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    const { data, error } = await supabase.from('student_workouts').select('id, title, workout, updated_at').eq('student_id', uid).order('updated_at', { ascending: false });
    if (error || !data) return;
    keep(data.map((r) => ({ id: r.id, title: r.title, workout: normWorkout(r.workout) })));
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setList(read()); load(); }, [key, load]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (id, title, workout) => {
    const w = normWorkout(workout);
    const row = { student_id: uid, title: String(title || '').trim().slice(0, 120) || '—', workout: w, updated_at: new Date().toISOString() };
    const q = id ? supabase.from('student_workouts').update(row).eq('id', id).select('id').single() : supabase.from('student_workouts').insert(row).select('id').single();
    const { data, error } = await q;
    if (error) return { error };
    const nid = (data && data.id) || id;
    keep([{ id: nid, title: row.title, workout: w }, ...read().filter((x) => x.id !== nid)]);
    return { id: nid };
  };
  const remove = async (id) => {
    const { error } = await supabase.from('student_workouts').delete().eq('id', id);
    if (error) return { error };
    keep(read().filter((x) => x.id !== id));
    return {};
  };
  return { list, save, remove, reload: load };
}

// ---------- програми з кількох тренувань ----------
// { v:1, mode:'cal'|'free', dows:[1,3,5], workouts:[{id,title,items}], weeks:[[workoutId,...],...] }
export const normProgram = (p) => {
  const workouts = (p && Array.isArray(p.workouts) ? p.workouts : []).map((w) => ({ id: w.id || newKey(), title: String(w.title || '').slice(0, 80), items: normWorkout(w).items }));
  const ids = new Set(workouts.map((w) => w.id));
  const weeks = (p && Array.isArray(p.weeks) ? p.weeks : []).map((wk) => (Array.isArray(wk) ? wk.filter((x) => ids.has(x)) : [])).slice(0, 24);
  const dows = (p && Array.isArray(p.dows) ? p.dows : [1, 3, 5]).map(Number).filter((d) => d >= 0 && d <= 6);
  return { v: 1, mode: p && p.mode === 'free' ? 'free' : 'cal', dows: [...new Set(dows)].sort(), workouts, weeks };
};
export const hasProgram = (p) => !!p && Array.isArray(p.weeks) && p.weeks.some((w) => w.length > 0);
// Усі тренування програми по черзі: [{ idx, wid, week, n }]
export function programSeq(p) {
  const out = [];
  (p.weeks || []).forEach((wk, wi) => wk.forEach((wid, n) => out.push({ idx: out.length, wid, week: wi, n })));
  return out;
}
// Дати для календарного режиму: від дня старту по днях тижня програми.
export function programDates(p, startISO, total) {
  const dows = p.dows && p.dows.length ? p.dows : [1, 3, 5];
  const out = [];
  const d = new Date(startISO + 'T12:00:00');
  for (let guard = 0; out.length < total && guard < 800; guard++) {
    if (dows.includes(d.getDay())) out.push(ymd(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayISO = () => ymd(new Date());

export function useSectionPrograms(uid) {
  const key = 'spg:v1:' + (uid || 'guest');
  const read = () => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
  const [map, setMap] = useState(read);
  const load = useCallback(async () => {
    if (!uid || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    const { data, error } = await supabase.from('section_programs').select('section_id, program');
    if (error || !data) return;
    const m = {};
    data.forEach((r) => { m[r.section_id] = normProgram(r.program); });
    setMap(m);
    try { localStorage.setItem(key, JSON.stringify(m)); } catch { /* ignore */ }
  }, [uid, key]);
  useEffect(() => { setMap(read()); load(); }, [key, load]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [load]);
  return { map, reload: load };
}

// Прогрес учня в програмі: зберігається на телефоні, на сервер іде фоном (для тренера).
export function useProgramRun(uid, sid) {
  const key = `prg:run:${uid || 'guest'}:${sid}`;
  const read = () => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } };
  const [run, setRun] = useState(read);
  const push = (n) => { if (uid && sid) supabase.from('program_runs').upsert({ student_id: uid, section_id: sid, started_on: n.started || null, done: n.done || {}, updated_at: new Date().toISOString() }).then(() => {}, () => {}); };
  const keep = (n) => { setRun(n); try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* ignore */ } push(n); };
  useEffect(() => {
    setRun(read());
    if (!uid || !sid || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    supabase.from('program_runs').select('started_on, done').eq('student_id', uid).eq('section_id', sid).maybeSingle().then(({ data }) => {
      if (!data) return;
      const loc = read();
      const done = { ...(data.done || {}), ...(loc.done || {}) };
      const n = { started: loc.started || data.started_on || '', done };
      setRun(n);
      try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* ignore */ }
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = () => { const r = read(); if (!r.started) keep({ ...r, started: todayISO() }); };
  const markDone = (idx) => { const r = read(); keep({ started: r.started || todayISO(), done: { ...(r.done || {}), [idx]: todayISO() } }); };
  const reset = () => keep({ started: '', done: {} });
  return { run, start, markDone, reset };
}
