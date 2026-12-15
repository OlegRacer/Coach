import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { expand } from './muscles.js';
import { estMin, normItem, normProgram, normWorkout, programSeq, todayISO } from './workoutPlan.js';

export const LEVELS = ['light', 'mid', 'hard'];
const online = () => typeof navigator === 'undefined' || navigator.onLine !== false;
const rd = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };

// Програма тренера: мета (назва, рівень, зони, розділ) видна всім, склад (body) лише тим, у кого є доступ (перевіряє сервер).
export const metaOf = (r) => ({
  id: r.id, title: r.title, level: r.level, zones: r.zones || [], section_id: r.section_id || null,
  kind: r.kind, n: r.n_workouts || 1, weeks: r.n_weeks || 1, min: r.est_min || 0, published: r.published !== false
});

// Підсумок для запису в таблицю з тіла програми
export function summaryOf(body) {
  const p = normProgram(body);
  const seq = programSeq(p);
  const first = p.workouts.find((w) => seq.length && w.id === seq[0].wid);
  return { kind: seq.length > 1 ? 'plan' : 'single', n_workouts: Math.max(1, seq.length), n_weeks: Math.max(1, p.weeks.filter((w) => w.length).length), est_min: first ? estMin(first.items) : 0 };
}
// Тіло для одного тренування
export const singleBody = (title, items) => normProgram({ mode: 'free', dows: [], workouts: [{ id: 'w1', title, items }], weeks: [['w1']] });

// Програми, які бачить учень: усі з розділів (мета, для замка) і ті, що видані індивідуально.
export function usePrograms(uid) {
  const key = 'wk:progs:' + (uid || 'guest');
  const [d, setD] = useState(() => rd(key, { list: [], mine: [], runs: {} }));
  const load = useCallback(async () => {
    if (!uid || !online()) return;
    const [a, b, c] = await Promise.all([
      supabase.from('wk_programs').select('*').order('created_at', { ascending: false }),
      supabase.from('wk_program_students').select('program_id').eq('student_id', uid),
      supabase.from('wk_runs').select('program_id, started_on, done, updated_at').eq('student_id', uid)
    ]);
    if (a.error) return;
    const assigned = new Set(((b.data) || []).map((x) => x.program_id));
    const runs = {};
    ((c.data) || []).forEach((r) => { runs[r.program_id] = { started: r.started_on || '', done: r.done || {}, at: r.updated_at }; });
    const n = { list: (a.data || []).map((r) => ({ ...metaOf(r), assigned: assigned.has(r.id) })), runs };
    setD((o) => ({ ...o, ...n }));
    wr(key, { ...d, ...n });
  }, [uid, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setD(rd(key, { list: [], mine: [], runs: {} })); load(); }, [key, load]);
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [load]);
  return { list: d.list || [], runs: d.runs || {}, reload: load };
}

// Програми, що підходять під вибрані зони (листки анатомії), за рівнями
export function matchZones(list, sel) {
  if (!sel || !sel.size) return [];
  return list.filter((p) => {
    const z = expand(p.zones);
    for (const x of z) if (sel.has(x)) return true;
    return false;
  }).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
}

// Склад однієї програми. locked=true, якщо сервер його не віддав (нема доступу).
export function useBody(pid, uid) {
  const key = 'wk:body:' + pid;
  const [st, setSt] = useState(() => { const c = rd(key, null); return { body: c ? normProgram(c) : null, locked: false, loading: !c }; });
  const load = useCallback(async () => {
    if (!pid || !uid) return;
    if (!online()) { setSt((s) => ({ ...s, loading: false })); return; }
    const { data, error } = await supabase.from('wk_program_bodies').select('body').eq('program_id', pid).maybeSingle();
    if (error) { setSt((s) => ({ ...s, loading: false })); return; }
    if (!data) { setSt({ body: null, locked: true, loading: false }); try { localStorage.removeItem(key); } catch { /* ignore */ } return; }
    wr(key, data.body);
    setSt({ body: normProgram(data.body), locked: false, loading: false });
  }, [pid, uid, key]);
  useEffect(() => { load(); }, [load]);
  return { ...st, reload: load };
}

// Прогрес учня в програмі: локально + фоново на сервер (для тренера)
export function useRun(uid, pid) {
  const key = `wk:run:${uid || 'guest'}:${pid}`;
  const read = () => rd(key, {});
  const [run, setRun] = useState(read);
  const push = (n) => { if (uid && pid) supabase.from('wk_runs').upsert({ student_id: uid, program_id: pid, started_on: n.started || null, done: n.done || {}, updated_at: new Date().toISOString() }).then(() => {}, () => {}); };
  const keep = (n) => { setRun(n); wr(key, n); push(n); };
  useEffect(() => {
    setRun(read());
    if (!uid || !pid || !online()) return;
    supabase.from('wk_runs').select('started_on, done').eq('student_id', uid).eq('program_id', pid).maybeSingle().then(({ data }) => {
      if (!data) return;
      const loc = read();
      const n = { started: loc.started || data.started_on || '', done: { ...(data.done || {}), ...(loc.done || {}) } };
      setRun(n); wr(key, n);
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const markDone = (idx) => { const r = read(); keep({ started: r.started || todayISO(), done: { ...(r.done || {}), [idx]: todayISO() } }); };
  const reset = () => keep({ started: '', done: {} });
  return { run, markDone, reset };
}

// Власні тренування учня
export function useMine(uid) {
  const key = 'wk:mine:' + (uid || 'guest');
  const [list, setList] = useState(() => rd(key, []));
  const keep = (l) => { setList(l); wr(key, l); };
  const load = useCallback(async () => {
    if (!uid || !online()) return;
    const { data, error } = await supabase.from('wk_mine').select('id, title, workout, updated_at').eq('student_id', uid).order('updated_at', { ascending: false });
    if (error || !data) return;
    keep(data.map((r) => ({ id: r.id, title: r.title, workout: normWorkout(r.workout) })));
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setList(rd(key, [])); load(); }, [key, load]);
  const save = async (id, title, workout) => {
    const w = normWorkout(workout);
    const row = { student_id: uid, title: String(title || '').trim().slice(0, 120) || '—', workout: w, updated_at: new Date().toISOString() };
    const q = id ? supabase.from('wk_mine').update(row).eq('id', id).select('id').single() : supabase.from('wk_mine').insert(row).select('id').single();
    const { data, error } = await q;
    if (error) return { error };
    const nid = (data && data.id) || id;
    keep([{ id: nid, title: row.title, workout: w }, ...rd(key, []).filter((x) => x.id !== nid)]);
    return { id: nid };
  };
  const remove = async (id) => {
    const { error } = await supabase.from('wk_mine').delete().eq('id', id);
    if (error) return { error };
    keep(rd(key, []).filter((x) => x.id !== id));
    return {};
  };
  return { list, save, remove, reload: load };
}

// Програма-розділ (розділ з галочкою «Програма тренувань»): вправи й підходи беруться з розділу.
// Підходи й повтори тренер задає текстом («10», «8-12»), тому беремо перше число.
const num = (v, d) => { const m = String(v == null ? '' : v).match(/\d+/); return m ? Number(m[0]) : d; };
export function sectionItems(sec, exs, titleOf) {
  const sets = (sec && sec.program_sets) || {};
  const cfg = sets.__cfg || {};
  return exs.filter((e) => e && !e.locked && e.published !== false).map((e) => {
    const q = sets[e.id] || {};
    const timed = q.m === 't';
    return normItem({ id: e.id, n: titleOf(e), mode: timed ? 'time' : 'reps', sets: num(q.s, 3), reps: num(q.r, 10), sec: num(q.t, 45), rest: num(q.rest, num(cfg.rest, 45)), tp: q.tp, tps: q.tps, sd: !!q.sd });
  });
}
