import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase.js';

// Готове тренування: { v:1, items:[{ k, id?, n, mode:'reps'|'time', sets, reps, kg, sec, rest, link, note }] }
// link=true: вправа в суперсеті з наступною (без відпочинку між ними, відпочинок після кола).
export const newKey = () => Math.random().toString(36).slice(2, 8);
const int = (v, d, lo, hi) => { const n = Math.round(Number(String(v).replace(',', '.'))); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const dec = (v) => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) && n > 0 ? Math.min(999, Math.round(n * 10) / 10) : 0; };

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
  note: String(x.note || '').slice(0, 200)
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
    else out.push({ type: 'single', key: grp[0].k, item: grp[0], sets: grp[0].sets, rest: grp[0].rest });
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
