import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import Media from '../components/Media.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL, mediaUrl } from '../lib/content.jsx';
import { dayStr } from '../lib/diary.js';
import { addEntry, lastSetOf, useTraining } from '../lib/workouts.js';
import { sendSession } from '../lib/workoutSession.js';
import { programSeq, stepsOf, tempoLen, tempoOf } from '../lib/workoutPlan.js';
import { sectionItems, useBody, useMine, usePrograms, useRun } from '../lib/wk.js';
import useScrollLock from '../lib/useScrollLock.js';
import useSheetDrag from '../lib/useSheetDrag.js';
import useWakeLock from '../lib/useWakeLock.js';
import Switch from '../components/Switch.jsx';

const mmss = (n) => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };

// М'які звуки відпочинку: один тихий тон за 5 с до кінця і два тони, коли відпочинок завершено.
let AC = null;
const unlock = () => { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch { /* ignore */ } };
const tone = (f, d, v, t0 = 0) => {
  if (!AC || localStorage.getItem('wp:mute') === '1') return;
  const o = AC.createOscillator(); const g = AC.createGain(); const t = AC.currentTime + t0;
  o.type = 'sine'; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + 0.05);
};
const warnSound = () => tone(660, 0.18, 0.05);
// Контроль темпу: коротка підказка тоном (пауза й утримання тихі).
const PH_HZ = { d: 330, u: 520, i: 400, e: 300 };
const phaseTone = (k) => { if (PH_HZ[k]) tone(PH_HZ[k], 0.16, 0.06); };
const endSound = () => { tone(660, 0.22, 0.07); tone(880, 0.35, 0.07, 0.2); try { if (navigator.vibrate) navigator.vibrate(60); } catch { /* ignore */ } };

// Нижнє вікно: скільки відпочивати між підходами (лише в цьому проходженні) і автостарт.
function RestSheet({ rs, setRs, plan, auto, onAuto, onApply, onReset, t }) {
  const open = !!rs;
  useScrollLock(open);
  const [ref, drag] = useSheetDrag(open, () => setRs(null));
  const val = rs ? rs.val : 0;
  const set = (v) => setRs({ ...rs, val: Math.max(0, Math.min(600, v)) });
  return createPortal(
    <div className={'sheet-root' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={() => setRs(null)} />
      <div className="sheet" ref={ref} role="dialog" aria-modal="true" aria-label={t('wp.restTitle')} style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}>
        <div className="sheet-head"><span className="sheet-grab" aria-hidden="true" /></div>
        <div className="sheet-body wk-sheet">
          <h2 className="h2">{t('wp.restTitle')}</h2>
          {open && (
            <>
              <div className="wp-step">
                <button type="button" aria-label="-5" onClick={() => set(val - 5)}>−</button>
                <b>{val} {t('wp.s')}</b>
                <button type="button" aria-label="+5" onClick={() => set(val + 5)}>+</button>
              </div>
              <div className="wp-pres">{[30, 45, 60, 90].map((n) => <button key={n} type="button" className={'chip' + (val === n ? ' active' : '')} onClick={() => set(n)}>{n}</button>)}</div>
              <div className="wp-seg">
                <button type="button" className={rs.scope === 'one' ? 'on' : ''} onClick={() => setRs({ ...rs, scope: 'one' })}>{t('wp.scopeOne')}</button>
                <button type="button" className={rs.scope === 'all' ? 'on' : ''} onClick={() => setRs({ ...rs, scope: 'all' })}>{t('wp.scopeAll')}</button>
              </div>
              <Switch on={auto} onChange={() => onAuto()}><b>{t('wp.auto')}</b><small>{t('wp.autoHint')}</small></Switch>
              <p className="muted small">{t('wp.restNote')}</p>
              <div className="row">
                <button type="button" className="btn-ghost" onClick={onReset}>{t('wp.restReset', { n: plan })}</button>
                <button type="button" className="btn-primary" onClick={onApply}>{t('ob.finish')}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function WorkoutPlayer() {
  const { kind, id } = useParams();
  const nav = useNavigate();
  const { t } = useI18n();
  const L = useL();
  const { user, isAdmin } = useAuth();
  const { exercise, section, exercisesOf, programExercisesOf } = useContent();
  const tr = useTraining(user);
  const mine = useMine(user && user.id);
  const [psid, pidx] = kind === 'p' ? String(id).split('~') : ['', ''];
  const pg = usePrograms(user && user.id);
  const pb = useBody(kind === 'p' ? psid : '', user && user.id);
  const pr = useRun(user && user.id, psid);
  const back = kind === 'c' ? `/section/${id}` : kind === 'p' ? (pg.list.find((x) => x.id === psid) || {}).kind === 'plan' ? `/wk/${psid}` : '/anatomy' : '/anatomy';

  const src = useMemo(() => {
    if (kind === 'p') {
      const meta = pg.list.find((x) => x.id === psid);
      const prog = pb.body;
      const st = prog ? programSeq(prog)[Number(pidx)] : null;
      const w = st ? prog.workouts.find((x) => x.id === st.wid) : null;
      if (!w) return null;
      const multi = programSeq(prog).length > 1;
      return { title: meta ? (multi && w.title ? `${meta.title} · ${w.title}` : meta.title) : w.title, workout: { items: w.items } };
    }
    if (kind === 'c') {
      const sec = section(id);
      if (!sec || !sec.is_program) return null;
      const items = sectionItems(sec, [...exercisesOf(id), ...programExercisesOf(id)], (e) => L(e.title));
      return items.length ? { title: L(sec.title), workout: { items, auto: !!((sec.program_sets || {}).__cfg || {}).auto } } : null;
    }
    const m = mine.list.find((x) => x.id === id);
    return m ? { title: m.title, workout: m.workout } : null;
  }, [kind, id, psid, pidx, pb.body, pg.list, mine.list, section, exercisesOf, programExercisesOf]); // eslint-disable-line react-hooks/exhaustive-deps

  const steps = useMemo(() => (src ? stepsOf(src.workout.items) : []), [src]);
  const runKey = `wp:run:${kind}:${id}`;
  const [run, setRun] = useState(() => { try { return JSON.parse(localStorage.getItem(runKey)) || {}; } catch { return {}; } });
  const done = run.done || {};
  const vals = run.vals || {};
  const logs = run.logs || [];
  const save = useCallback((p) => setRun((r) => { const n = { ...r, ...p }; try { localStorage.setItem(runKey, JSON.stringify(n)); } catch { /* ignore */ } return n; }), [runKey]);
  const [open, setOpen] = useState(0);
  const [rest, setRest] = useState(null);
  const [, setNow] = useState(0);
  const [tm, setTm] = useState(null); // таймер вправи на час: { key, left }
  const [fin, setFin] = useState(false);
  const [rpe, setRpe] = useState(0);
  useWakeLock(!fin); // екран не гасне, поки тренування відкрите
  const [mute, setMute] = useState(() => localStorage.getItem('wp:mute') === '1');
  const refs = useRef({});
  const restRef = useRef(null);
  restRef.current = rest;
  // Автостарт: після відпочинку наступний підхід починається сам (вправи на час стартують, для повторів підсвічується підхід).
  const [auto, setAuto] = useState(() => { try { const v = localStorage.getItem('wp:auto'); return v === null ? null : v === '1'; } catch { return null; } });
  const autoOn = auto === null ? !!(src && src.workout && src.workout.auto) : auto;
  const [cd, setCd] = useState(0); // відлік 3-2-1 перед автостартом
  const [hl, setHl] = useState(''); // підсвічений підхід (повтори)
  const [rs, setRs] = useState(null); // вікно «Відпочинок»: { si, val, scope }
  const [tp, setTp] = useState(null); // темп для повторів: { k, si, r, ph, total, rep, pi, left, pause }
  const tpRef = useRef(null);
  tpRef.current = tp;
  const tpDone = useRef(() => {});
  const cdRef = useRef(null);
  const autoRef = useRef(false);
  const openRef = useRef(0);
  const runRef = useRef({});
  const autoFn = useRef(() => {});
  autoRef.current = autoOn;
  openRef.current = open;
  runRef.current = run;
  const clearCd = useCallback(() => { if (cdRef.current) { clearInterval(cdRef.current.h); cdRef.current = null; } setCd(0); }, []);
  const startCountdown = (fn) => {
    clearCd();
    let n = 3;
    setCd(n); tone(660, 0.12, 0.05);
    const h = setInterval(() => {
      n -= 1;
      if (n > 0) { setCd(n); tone(660, 0.12, 0.05); } else { clearInterval(h); cdRef.current = null; setCd(0); fn(); }
    }, 1000);
    cdRef.current = { h, fn };
  };
  useEffect(() => () => { if (cdRef.current) clearInterval(cdRef.current.h); }, []);
  const restOf = (s) => { const r = runRef.current; const o = (r.rov || {})[s.key]; return o != null ? o : r.rall != null ? r.rall : s.rest; };

  const nameOf = (it) => { const e = it.id ? exercise(it.id) : null; return (e && !e.locked && L(e.title)) || it.n; };
  const stepName = (s) => (s.type === 'group' ? s.items.map(nameOf).join(' + ') : nameOf(s.item));
  const dk = (s, r) => (s.type === 'group' ? `g:${s.key}:${r}` : `${s.item.k}:${r}`);
  const setIdxOf = (s, r) => (s.sides ? Math.floor(r / 2) : r);
  const sideOf = (s, r) => (s.sides ? (r % 2 === 0 ? 'L' : 'R') : '');
  const sideName = (s, r) => (sideOf(s, r) === 'L' ? t('wp.sideL') : sideOf(s, r) === 'R' ? t('wp.sideR') : '');
  const slotLabel = (s, r) => (s.sides ? t(sideOf(s, r) === 'L' ? 'sd.l' : 'sd.r') + (Math.floor(r / 2) + 1) : String(r + 1));
  const firstOpen = (s) => { for (let q = 0; q < s.sets; q++) { if (!done[dk(s, q)]) return q; } return -1; };
  const stepDone = (s) => Array.from({ length: s.sets }, (_, r) => !!done[dk(s, r)]).every(Boolean);
  const doneCount = steps.filter(stepDone).length;

  const closeRest = useCallback(() => {
    const R = restRef.current;
    if (!R) return;
    clearCd();
    if (R.kind === 'side') { clearCd(); setRest(null); return; }
    const l = { ex: R.ex, kind: R.kind, planned: R.planned, actual: Math.round((Date.now() - R.t0) / 1000), plus: Math.max(0, R.plus), ...(R.next ? { next: R.next } : {}) };
    setRun((r) => { const n = { ...r, logs: [...(r.logs || []), l] }; try { localStorage.setItem(runKey, JSON.stringify(n)); } catch { /* ignore */ } return n; });
    setRest(null);
  }, [runKey, clearCd]);
  const startRest = (planned, kindR, ex, next) => {
    closeRest();
    if (kindR === 'set' && !planned) return;
    setRest({ planned, kind: kindR, ex, next, t0: Date.now(), plus: 0, w: 0, e: false });
  };

  // тік таймера відпочинку, звуки
  useEffect(() => {
    if (!rest) return undefined;
    const h = setInterval(() => {
      const R = restRef.current;
      if (!R) return;
      const left = Math.round(R.planned + R.plus * 15 - (Date.now() - R.t0) / 1000);
      if (left <= 5 && left > 0 && R.w !== left) { R.w = left; if (left === 5) warnSound(); }
      if (left <= 0 && !R.e) { R.e = true; endSound(); }
      if (left > 5) R.e = false;
      if (left > 0) R.a = false;
      if (left <= 0 && !R.a && autoRef.current && !cdRef.current) { R.a = true; autoFn.current(R.kind); }
      setNow((x) => x + 1);
    }, 250);
    return () => clearInterval(h);
  }, [!!rest]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (restRef.current) closeRest(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // темп для повторів: крок раз на секунду; наприкінці підхід відмічається сам
  useEffect(() => {
    if (!tp || tp.pause) return undefined;
    const h = setInterval(() => {
      const c = tpRef.current;
      if (!c || c.pause) return;
      let { rep, pi, left } = c;
      left -= 1;
      if (left <= 0) {
        pi += 1;
        if (pi >= c.ph.length) { rep += 1; pi = 0; }
        if (rep > c.total) { clearInterval(h); tpRef.current = null; setTp(null); endSound(); tpDone.current(c); return; }
        left = c.ph[pi].s;
        phaseTone(c.ph[pi].k);
      }
      const n = { ...c, rep, pi, left };
      tpRef.current = n;
      setTp(n);
    }, 1000);
    return () => clearInterval(h);
  }, [tp && tp.k, tp && tp.pause]); // eslint-disable-line react-hooks/exhaustive-deps

  const goNext = (idx, nextDone) => {
    const i = steps.findIndex((s, j) => j > idx && !nextDone(s));
    const j = i >= 0 ? i : steps.findIndex((s) => !nextDone(s));
    if (j < 0) return -1;
    setOpen(j);
    setTimeout(() => { const el = refs.current[j]; if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 120);
    return j;
  };
  const onDone = (si, nd, r) => {
    const s = steps[si];
    const all = (x) => (x === s ? true : stepDone(x));
    if (s.sides && r != null && r % 2 === 0 && !nd(s)) {
      // після лівої сторони: коротка пауза «Зміни сторону» (5 с)
      startRest(5, 'side', stepName(s), sideName(s, r + 1));
    } else if (nd(s)) {
      const j = goNext(si, all);
      startRest(restOf(s), 'move', stepName(s), j >= 0 ? stepName(steps[j]) : '');
    } else startRest(restOf(s), 'set', stepName(s));
  };
  const toggle = (si, r) => {
    unlock();
    const s = steps[si];
    const k = dk(s, r);
    const on = !done[k];
    const nd = { ...done, [k]: on };
    save({ done: nd, ...(run.t0 ? {} : { t0: Date.now() }) });
    if (!on) { closeRest(); return; }
    onDone(si, (x) => Array.from({ length: x.sets }, (_, q) => !!nd[dk(x, q)]).every(Boolean), r);
  };
  const runTime = (si, r) => {
    unlock();
    const s = steps[si];
    const it = s.item;
    const k = dk(s, r);
    if (done[k]) { save({ done: { ...done, [k]: false } }); return; }
    if (!run.t0) save({ t0: Date.now() });
    closeRest();
    let left = it.sec;
    setTm({ key: k, left });
    const h = setInterval(() => {
      left -= 1;
      setTm({ key: k, left });
      if (left <= 0) {
        clearInterval(h);
        setTm(null);
        endSound();
        setRun((rr) => {
          const nd = { ...(rr.done || {}), [k]: true };
          const n = { ...rr, done: nd };
          try { localStorage.setItem(runKey, JSON.stringify(n)); } catch { /* ignore */ }
          setTimeout(() => onDone(si, (x) => Array.from({ length: x.sets }, (_, q) => !!nd[dk(x, q)]).every(Boolean), r), 0);
          return n;
        });
      }
    }, 1000);
  };
  const startTempo = (si, r) => {
    unlock();
    const s = steps[si];
    const it = s && s.item;
    const ph = it && tempoOf(it, setIdxOf(s, r));
    if (!ph || tm) return;
    clearCd();
    closeRest();
    if (!run.t0) save({ t0: Date.now() });
    const total = Math.max(1, Math.round(num(valOf(it, r).r)) || it.reps);
    const c = { k: dk(s, r), si, r, ph, total, rep: 1, pi: 0, left: ph[0].s, pause: false };
    tpRef.current = c;
    setTp(c);
    phaseTone(ph[0].k);
  };
  tpDone.current = (c) => { if (!done[c.k]) toggle(c.si, c.r); };
  autoFn.current = (kindR) => {
    const si = openRef.current;
    const s = steps[si];
    if (!s) return;
    const dn = runRef.current.done || {};
    let r = -1;
    for (let q = 0; q < s.sets; q++) { if (!dn[dk(s, q)]) { r = q; break; } }
    if (r < 0) return;
    const go = () => {
      if (s.type === 'single' && s.item.mode === 'time') runTime(si, r);
      else if (s.type === 'single' && tempoOf(s.item, setIdxOf(s, r))) startTempo(si, r);
      else { closeRest(); tone(880, 0.14, 0.07); setHl(`${si}:${r}`); setTimeout(() => setHl(''), 6000); }
    };
    if (kindR === 'side') go(); else startCountdown(go);
  };
  const setVal = (k, p) => save({ vals: { ...vals, [k]: { ...(vals[k] || {}), ...p } } });
  const valOf = (it, r) => {
    const v = vals[`${it.k}:${r}`] || {};
    const last = it.mode === 'reps' && !it.kg ? lastSetOf(nameOf(it), it.id) : null;
    return { kg: v.kg != null ? v.kg : (it.kg || (last && last.kg) || 0), r: v.r != null ? v.r : it.reps };
  };

  const applyRest = () => {
    if (!rs) return;
    if (rs.scope === 'all') save({ rall: rs.val, rov: {} });
    else save({ rov: { ...(run.rov || {}), [steps[rs.si].key]: rs.val } });
    setRs(null);
  };
  const resetRest = () => {
    if (!rs) return;
    const rov = { ...(run.rov || {}) };
    delete rov[steps[rs.si].key];
    save({ rov, ...(rs.scope === 'all' ? { rall: null, rov: {} } : {}) });
    setRs(null);
  };
  const toggleAuto = () => { const v = !autoOn; setAuto(v); try { localStorage.setItem('wp:auto', v ? '1' : '0'); } catch { /* ignore */ } if (!v) clearCd(); };
  const finishNow = () => { closeRest(); setFin(true); };
  const result = () => {
    const out = [];
    steps.forEach((s) => {
      const list = s.type === 'group' ? s.items : [s.item];
      list.forEach((it) => {
        const sets = [];
        for (let r = 0; r < s.sets; r++) {
          const dkey = s.type === 'group' ? `g:${s.key}:${r}` : `${it.k}:${r}`;
          if (!done[dkey]) continue;
          if (it.mode === 'time') sets.push({ r: 0, kg: 0, sec: it.sec });
          else { const v = valOf(it, r); sets.push({ r: Math.round(num(v.r)), kg: num(v.kg) }); }
        }
        if (sets.length) out.push({ ...(it.id ? { id: it.id } : {}), name: nameOf(it), sets });
      });
    });
    return out;
  };
  const totalSets = () => result().reduce((s, e) => s + e.sets.length, 0);
  const saveLog = () => {
    const ex = result();
    if (ex.length) addEntry(dayStr(), { kind: 's', name: src.title, ex, src: 'workout', ...(tr.rpeOn && rpe ? { rpe } : {}) });
    // Таймінги для тренера: лише коли діє ведення
    if (ex.length && tr.coachOn && user) {
      sendSession(user.id, { title: src.title, started_at: new Date(run.t0 || Date.now() - 60000).toISOString(), ended_at: new Date().toISOString(), data: { kind, ref: id, ex, rests: logs, ...(rpe ? { rpe } : {}) } });
    }
    try { localStorage.removeItem(runKey); } catch { /* ignore */ }
    if (kind === 'p' && ex.length) pr.markDone(Number(pidx));
    nav(back, { replace: true });
  };
  const restart = () => { try { localStorage.removeItem(runKey); } catch { /* ignore */ } setRun({}); setRest(null); setFin(false); setOpen(0); };

  // темп для вправ на час: слово фази під кільцем і тон при зміні фази
  const timeTempo = () => {
    if (!tm) return null;
    const si = steps.findIndex((x) => x.type === 'single' && tm.key.startsWith(x.item.k + ':'));
    if (si < 0) return null;
    const s = steps[si];
    const r = parseInt(tm.key.split(':').pop(), 10) || 0;
    const ph = tempoOf(s.item, setIdxOf(s, r));
    if (!ph) return null;
    const cyc = tempoLen(ph);
    const el = Math.max(0, s.item.sec - tm.left);
    let pos = el % cyc;
    let pi = 0;
    while (pi < ph.length - 1 && pos >= ph[pi].s) { pos -= ph[pi].s; pi++; }
    return { key: Math.floor(el / cyc) + ':' + pi, k: ph[pi].k, cycle: Math.floor(el / cyc) + 1 };
  };
  const tt = timeTempo();
  useEffect(() => { if (tt) phaseTone(tt.k); }, [tt && tt.key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!src) {
    return <main className="page"><TopBar title={t('wp.title')} to={back} /><p className="muted">{t('wp.noWorkout')}</p></main>;
  }
  const R = rest;
  const left = R ? Math.round(R.planned + R.plus * 15 - (Date.now() - R.t0) / 1000) : 0;
  const over = R && left < 0;
  const elapsed = R ? Math.round((Date.now() - R.t0) / 1000) : 0;
  const pct = steps.length ? Math.round((doneCount / steps.length) * 100) : 0;

  if (fin) {
    return (
      <main className="page wide wp-play">
        <TopBar title={src.title} to={back} />
        <section className="wp-glass wp-fin">
          <div className="wp-fin-e">🎉</div>
          <h2 className="h2">{t('wp.finishTitle')}</h2>
          <p className="muted">{t('wp.finishSub', { e: result().length, s: totalSets() })}</p>
          {tr.rpeOn && (
            <>
              <p className="muted small">{t('wp.rpeAsk')}</p>
              <div className="wp-rpe">{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <button key={n} type="button" className={rpe === n ? 'on' : ''} onClick={() => setRpe(rpe === n ? 0 : n)}>{n}</button>)}</div>
            </>
          )}
          <button type="button" className="btn-primary" disabled={!totalSets()} onClick={saveLog}>{t('wp.saveLog')}</button>
          <button type="button" className="btn-ghost" onClick={() => setFin(false)}>{t('wp.back')}</button>
        </section>
      </main>
    );
  }

  return (
    <main className="page wide wp-play">
      <TopBar title={src.title} to={back} />
      <div className="wp-bar" aria-label={pct + '%'}><i style={{ width: pct + '%' }} /></div>
      <Switch on={autoOn} onChange={() => toggleAuto()}>{t('wp.auto')}</Switch>
      {steps.map((s, si) => {
        const dn = stepDone(s);
        const cur = open === si;
        const list = s.type === 'group' ? s.items : [s.item];
        const mk = s.type === 'single' ? (s.sides ? ' · ◀▶' : '') + (tempoOf(s.item, 0) ? ' · ⏱' : '') : '';
        const sub = s.type === 'group'
          ? `${list.map(nameOf).join(' + ')} · ${s.sets}`
          : s.item.mode === 'time' ? `${s.item.sets} × ${s.item.sec} ${t('wp.s')}${mk}` : `${s.item.sets} × ${s.item.reps}${s.item.kg ? ' · ' + s.item.kg + ' ' + t('wp.kgS') : ''}${mk}`;
        const first = list[0];
        const ex0 = first.id ? exercise(first.id) : null;
        return (
          <section key={s.key} ref={(el) => { refs.current[si] = el; }} className={'wp-glass wp-ex' + (cur ? ' open' : '') + (dn ? ' done' : '')}>
            <button type="button" className="wp-ex-head" aria-expanded={cur} onClick={() => setOpen(cur ? -1 : si)}>
              <span className="wp-ex-n">{s.type === 'group' ? '🔁' : si + 1}</span>
              <span className="wp-ex-t"><b>{s.type === 'group' ? t('wp.superName', { n: si + 1 }) : nameOf(first)}</b><small>{sub}</small></span>
              <span className={'wp-chk' + (dn ? ' on' : '')} aria-hidden="true">{dn ? '✓' : ''}</span>
            </button>
            {cur && (
              <div className="wp-ex-body">
                <button type="button" className="wp-chip" onClick={() => setRs({ si, val: restOf(s), scope: 'one' })}>⏱ {t('wp.restChip', { n: restOf(s) })} ✎</button>
                {s.type === 'single' && first.note && <p className="wp-note-t">💬 {first.note}</p>}
                {s.type === 'single' && ex0 && !ex0.locked && ex0.preview && (
                  <div className="wp-media"><Media src={mediaUrl(ex0.preview)} title={nameOf(first)} /></div>
                )}
                {s.type === 'single' && first.id && ex0 && !ex0.locked && <Link className="link-btn small" to={`/exercise/${first.id}`}>{t('wp.details')}</Link>}
                {s.type === 'single' && first.mode === 'reps' && (() => {
                  const fr = firstOpen(s);
                  const ph = fr >= 0 ? tempoOf(first, setIdxOf(s, fr)) : null;
                  const act = tp && tp.si === si ? tp : null;
                  if (!ph && !act) return null;
                  if (act) {
                    return (
                      <div className="wp-tempo run" role="timer">
                        {s.sides && <span className="wp-side">{act.r % 2 === 0 ? '◀ ' + t('wp.sideL') : t('wp.sideR') + ' ▶'}</span>}
                        <b className="wp-tw">{t('tmp.' + act.ph[act.pi].k)}</b>
                        <span className="wp-tn">{act.left}</span>
                        <small>{t('wp.repOf', { a: act.rep, b: act.total })}</small>
                        <div className="row">
                          <button type="button" className="btn-ghost" onClick={() => setTp({ ...act, pause: !act.pause })}>{act.pause ? t('wp.tempoResume') : t('wp.tempoPause')}</button>
                          <button type="button" className="btn-ghost" onClick={() => { tpRef.current = null; setTp(null); }}>{t('wp.tempoStop')}</button>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div className="wp-tempo">
                      <span className="wp-tchip">{t('wp.tempoChip', { t: ph.map((f) => t('tmp.' + f.k) + ' ' + f.s).join(' · ') })}</span>
                      <button type="button" className="btn-primary" disabled={!!tm || !!tp} onClick={() => startTempo(si, fr)}>{t('wp.tempoStart')}</button>
                    </div>
                  );
                })()}
                {s.type === 'single' && first.mode === 'reps' && Array.from({ length: s.sets }, (_, r) => {
                  const v = valOf(first, r); const k = dk(s, r);
                  return (
                    <div key={r} className={'wp-set' + (done[k] ? ' ok' : '') + (hl === `${si}:${r}` ? ' hl' : '')}>
                      <span className="wp-sn">{slotLabel(s, r)}</span>
                      <label><input inputMode="decimal" value={v.kg} onChange={(e) => setVal(k, { kg: e.target.value })} /><span>{t('wp.kgS')}</span></label>
                      <label><input inputMode="numeric" value={v.r} onChange={(e) => setVal(k, { r: e.target.value })} /><span>{t('wp.repsS')}</span></label>
                      <button type="button" className={'wp-tick' + (done[k] ? ' on' : '')} aria-label={t('wp.done')} aria-pressed={!!done[k]} onClick={() => toggle(si, r)}>{done[k] ? '✓' : ''}</button>
                    </div>
                  );
                })}
                {s.type === 'single' && first.mode === 'time' && (() => {
                  const fr = Array.from({ length: s.sets }, (_, r) => r).find((r) => !done[dk(s, r)]);
                  const r = fr == null ? s.sets - 1 : fr;
                  const k = dk(s, r); const on = tm && tm.key === k; const fin = fr == null;
                  const p = fin ? 100 : on ? Math.round(((first.sec - tm.left) / Math.max(1, first.sec)) * 100) : 0;
                  return (
                    <div className="wp-timer">
                      {s.sides && !fin && <span className="wp-side">{r % 2 === 0 ? '◀ ' + t('wp.sideL') : t('wp.sideR') + ' ▶'}</span>}
                      <span className="muted small">{t('wp.setOf', { a: setIdxOf(s, r) + 1, b: first.sets })}</span>
                      <div className={'wp-ring' + (fin ? ' ok' : '') + (on ? ' run' : '')} style={{ '--p': p }}>
                        <div className="wp-ring-in">{fin ? <b className="wp-ring-ok">✓</b> : <><b>{on ? tm.left : first.sec}</b><small>{on && tt ? t('tmp.' + tt.k) : t('wp.s')}</small></>}</div>
                      </div>
                      {on && tt && <small className="muted">{t('wp.cycle', { n: tt.cycle })}</small>}
                      {s.sides && !fin && r % 2 === 0 && <small className="muted">{t('wp.sideNext', { n: t('wp.sideR') })}</small>}
                      <button type="button" className={fin ? 'btn-ghost' : 'btn-primary'} disabled={fin || (!!tm && !on) || !!tp} onClick={() => runTime(si, r)}>{fin ? t('wp.done') : on ? t('wp.running') : t('wp.go')}</button>
                    </div>
                  );
                })()}
                {s.type === 'group' && (
                  <>
                    <p className="muted small">{t('wp.superLabel')}</p>
                    {Array.from({ length: s.sets }, (_, r) => {
                      const k = dk(s, r);
                      return (
                        <div key={r} className={'wp-round' + (done[k] ? ' ok' : '') + (hl === `${si}:${r}` ? ' hl' : '')}>
                          <b>{t('wp.round', { a: r + 1, b: s.sets })}</b>
                          {s.items.map((it) => {
                            const v = valOf(it, r);
                            return (
                              <div key={it.k} className="wp-round-ex">
                                <span className="wp-round-n">{nameOf(it)}</span>
                                {it.mode === 'reps' ? (
                                  <>
                                    <label><input inputMode="decimal" value={v.kg} onChange={(e) => setVal(`${it.k}:${r}`, { kg: e.target.value })} /><span>{t('wp.kgS')}</span></label>
                                    <label><input inputMode="numeric" value={v.r} onChange={(e) => setVal(`${it.k}:${r}`, { r: e.target.value })} /><span>{t('wp.repsS')}</span></label>
                                  </>
                                ) : <span className="muted">{it.sec} {t('wp.s')}</span>}
                              </div>
                            );
                          })}
                          <button type="button" className={done[k] ? 'btn-ghost' : 'btn-primary'} onClick={() => toggle(si, r)}>{done[k] ? '✓ ' + t('wp.roundDone') : t('wp.roundDone')}</button>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            )}
          </section>
        );
      })}
      <button type="button" className="btn-primary wp-finish" disabled={doneCount === 0} onClick={finishNow}>{t('wp.finishNow')}</button>
      {logs.length > 0 && <button type="button" className="btn-ghost" onClick={restart}>{t('wp.restart')}</button>}

      {R && (
        <div className={'wp-rest' + (over ? ' over' : '')} role="timer">
          <div>
            <div className="wp-rest-t">{cd > 0 ? cd : over ? '+' + mmss(-left) : mmss(Math.max(0, left))}</div>
            <small>{cd > 0 ? t('wp.autoGo') : R.kind === 'side' ? t('wp.sideSwap') + (R.next ? ' · ' + R.next : '') : R.kind === 'move' && R.next ? t('wp.moveTo', { n: R.next }) + (over ? ' · ' + t('wp.over') : '') : t('wp.restL') + (over ? ' · ' + t('wp.over') : '')}</small>
            <small className="wp-rest-sub">{t('wp.pauseTotal', { t: mmss(elapsed) })}{R.plus > 0 ? ` · +15 ${t('wp.s')} × ${R.plus}` : R.plus < 0 ? ` · −15 ${t('wp.s')} × ${-R.plus}` : ''}</small>
          </div>
          <span className="wp-sp" />
          <button type="button" className="wp-rbtn" aria-label={t('wp.sound')} onClick={() => { const m = !mute; setMute(m); try { localStorage.setItem('wp:mute', m ? '1' : '0'); } catch { /* ignore */ } }}>{mute ? '🔕' : '🔔'}</button>
          {cd > 0 ? (
            <>
              <button type="button" className="wp-rbtn" onClick={clearCd}>{t('wp.pause')}</button>
              <button type="button" className="wp-rbtn go" onClick={() => { const c = cdRef.current; if (c) { clearInterval(c.h); cdRef.current = null; setCd(0); c.fn(); } }}>{t('wp.goNow')}</button>
            </>
          ) : (
            <>
              <button type="button" className="wp-rbtn" disabled={R.planned + (R.plus - 1) * 15 < 0} onClick={() => { R.plus -= 1; setNow((x) => x + 1); }}>−15</button>
              <button type="button" className="wp-rbtn" onClick={() => { R.plus += 1; setNow((x) => x + 1); }}>+15 {t('wp.s')}</button>
              <button type="button" className="wp-rbtn" onClick={closeRest}>{t('wp.skip')}</button>
            </>
          )}
        </div>
      )}
      <RestSheet rs={rs} setRs={setRs} plan={rs ? steps[rs.si].rest : 0} auto={autoOn} onAuto={toggleAuto} onApply={applyRest} onReset={resetRest} t={t} />
    </main>
  );
}
