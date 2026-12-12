import { supabase } from './supabase.js';

// Таймінги тренування для тренера. Пишуться лише коли в учня діє ведення; без ведення лишаються на телефоні й нікуди не йдуть.
const qk = (uid) => `wp:sq:${uid}`;
const readQ = (uid) => { try { return JSON.parse(localStorage.getItem(qk(uid))) || []; } catch { return []; } };
const writeQ = (uid, q) => { try { localStorage.setItem(qk(uid), JSON.stringify(q.slice(-20))); } catch { /* ignore */ } };

async function insert(uid, s) {
  const { error } = await supabase.from('workout_sessions').insert({ student_id: uid, title: s.title, started_at: s.started_at, ended_at: s.ended_at, data: s.data });
  // 42501: ведення вже закінчилось, сервер не приймає. Повторювати немає сенсу.
  return !error || error.code === '42501';
}
export async function sendSession(uid, s) {
  if (!uid) return;
  let ok = false;
  try { ok = await insert(uid, s); } catch { ok = false; }
  if (!ok) writeQ(uid, [...readQ(uid), s]);
}
export async function flushSessions(uid) {
  if (!uid) return;
  const q = readQ(uid);
  if (!q.length) return;
  const left = [];
  for (const s of q) {
    let ok = false;
    try { ok = await insert(uid, s); } catch { ok = false; }
    if (!ok) left.push(s);
  }
  writeQ(uid, left);
}

// Звіт для тренера з журналу відпочинку: logs = [{ ex, kind:'set'|'move', planned, actual, plus, next? }]
export function report(logs = []) {
  const sets = logs.filter((l) => l.kind === 'set');
  const moves = logs.filter((l) => l.kind === 'move' && l.next); // пауза після останньої вправи не є переходом
  const sum = (a) => a.reduce((s, l) => s + (l.actual || 0), 0);
  const worstMove = moves.slice().sort((a, b) => (b.actual - b.planned) - (a.actual - a.planned))[0] || null;
  const order = [];
  const by = {};
  logs.forEach((l) => { if (!by[l.ex]) { by[l.ex] = []; order.push(l.ex); } by[l.ex].push(l); });
  const rows = order.map((ex) => {
    const ss = by[ex].filter((l) => l.kind === 'set');
    const mv = by[ex].find((l) => l.kind === 'move' && l.next) || null;
    const avg = ss.length ? Math.round(sum(ss) / ss.length) : 0;
    const planned = ss.length ? ss[0].planned : 0;
    return {
      ex, avg, planned, plus: by[ex].reduce((s, l) => s + (l.plus || 0), 0),
      long: ss.length > 0 && avg - planned > 20,
      move: mv ? { next: mv.next, actual: mv.actual, planned: mv.planned, over: mv.actual - mv.planned } : null
    };
  });
  return { restTotal: sum(sets), moveTotal: sum(moves), plusTotal: logs.reduce((s, l) => s + (l.plus || 0), 0), worstMove, rows };
}
