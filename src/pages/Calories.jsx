import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import FeatureLock from '../components/FeatureLock.jsx';
import { useFeature } from '../lib/features.js';
import TopBar from '../components/TopBar.jsx';
import Locked from '../components/Locked.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent } from '../lib/content.jsx';
import { supabase } from '../lib/supabase.js';
import { MACRO_ICON } from '../lib/macroIcons.jsx';
import MacroSheet from '../components/MacroSheet.jsx';
import LifeInfoSheet from '../components/LifeInfoSheet.jsx';
import { CAL_GOALS, bmr, ownBody as bodyOf, complete, round10, goalValue, readCalGoal, macros, calcTdee, dayAvgSteps, calibrate, readLife, refreshLife, writeCalAdj } from '../lib/calories.js';
import { myTotals } from '../lib/workouts.js';
import { dayPlan } from '../lib/goals.js';
import { readDyn, writeDyn, useDynPlan, weekDays } from '../lib/dyn.js';
import { dayStr } from '../lib/diary.js';
import { lastMeasure, leanMass, readLbm, writeLbm, useBody } from '../lib/body.js';

// Вертикальна карусель: видно один пункт. onSettle(i) — коли прокрутка зупинилась на пункті (за потреби); marks — які крапки підсвічені.
function VCar({ count, index, initial, onSettle, marks, label, children }) {
  const ref = useRef(null);
  const timer = useRef(null);
  const prog = useRef(false);
  const [idx, setIdx] = useState(index || 0);
  // Захист від випадкового свайпу: карусель «заблокована» (сторінка гортається вільно), поки по ній не торкнулись; за 4 с без дій блокується знову
  const [open, setOpen] = useState(false);
  const lock = useRef(null);
  const arm = () => {
    clearTimeout(lock.current);
    lock.current = setTimeout(() => setOpen(false), 4000);
  };
  useEffect(() => () => { clearTimeout(lock.current); clearTimeout(timer.current); }, []);
  const go = (i, smooth = true) => {
    const el = ref.current;
    if (!el) return;
    prog.current = true;
    el.scrollTo({ top: i * el.clientHeight, behavior: smooth ? 'smooth' : 'auto' });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { prog.current = false; }, 450);
  };
  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    const i = Math.max(0, Math.min(count - 1, Math.round(el.scrollTop / el.clientHeight)));
    setIdx(i);
    if (open) arm();
    if (prog.current || !onSettle) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onSettle(i), 160);
  };
  useEffect(() => {
    if (index >= 0 && index !== idx) { setIdx(index); go(index, false); }
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const i = initial != null ? initial : index; go(i >= 0 ? i : 0, false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="cal-car-wrap">
      <div className={'cal-car' + (open ? ' open' : '')} ref={ref} onScroll={onScroll} onClick={() => { if (!open) { setOpen(true); arm(); } }}>
        {Array.from({ length: count }, (_, i) => (
          <div className="cal-car-item" key={i}>{children(i)}</div>
        ))}
      </div>
      <div className="cal-dots" role="group" aria-label={label}>
        {Array.from({ length: count }, (_, i) => (
          <button type="button" key={i} className={'cal-dot' + (i === idx ? ' on' : '') + (marks && marks[i] ? ' mark' : '')} aria-label={String(i + 1)} onClick={() => { go(i); if (open) arm(); }} />
        ))}
      </div>
    </div>
  );
}


// Довге натискання (≈0,5 с) без руху пальця: відкриває пояснення; наступний «клік» після нього гасимо.
function useLongPress(onLong) {
  const timer = useRef(null);
  const start = useRef(null);
  const fired = useRef(false);
  const cancel = () => { clearTimeout(timer.current); timer.current = null; };
  return {
    onPointerDown: (e) => {
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      cancel();
      timer.current = setTimeout(() => { fired.current = true; timer.current = null; if (navigator.vibrate) try { navigator.vibrate(15); } catch { /* ignore */ } onLong(); }, 500);
    },
    onPointerMove: (e) => { if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 8) cancel(); },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu: (e) => { e.preventDefault(); },
    onClickCapture: (e) => { if (fired.current) { e.preventDefault(); e.stopPropagation(); fired.current = false; } },
    style: { WebkitTouchCallout: 'none', WebkitUserSelect: 'none', userSelect: 'none' }
  };
}

// Варіант «Робота й побут»: тап — вибрати, утримання — пояснення
function LifeOption({ o, on, locale, onPick, onInfo }) {
  const lp = useLongPress(() => onInfo(o));
  return (
    <button type="button" className={'also-row chat-pick' + (on ? ' on' : '')} onClick={() => onPick(o.id)} aria-pressed={on} {...lp}>
      <span>
        <b>{(o.title || {})[locale] || (o.title || {}).uk}</b>
        <br />
        <span className="muted small">{(o.hint || {})[locale] || (o.hint || {}).uk}</span>
      </span>
    </button>
  );
}

const num = (v, lo, hi) => {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};

// Плитка «Калорії»: базовий обмін за даними з анкети; відсутні дані можна вписати тут; потім вибір активності.
export default function Calories() {
  const { t, locale } = useI18n();
  const { user, details, refreshDetails } = useAuth();
  const { sectionOpen } = useContent();
  const body = bodyOf(details);
  const ok = complete(body);
  const [editing, setEditing] = useState(false);
  const [gender, setGender] = useState(body.gender);
  const [height, setHeight] = useState(body.height ? String(body.height) : '');
  const [weight, setWeight] = useState(body.weight ? String(body.weight) : '');
  const [year, setYear] = useState(body.year ? String(body.year) : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [, setTick] = useState(0);
  const [dyn, setDynS] = useState(readDyn);
  const [lbmOn, setLbmOn] = useState(readLbm);
  const dynOk = useFeature('dyn');
  useBody();
  useEffect(() => {
    const on = () => setTick((x) => x + 1);
    ['work-change', 'diary-change', 'cal-goal'].forEach((e) => window.addEventListener(e, on));
    refreshLife();
    return () => ['work-change', 'diary-change', 'cal-goal'].forEach((e) => window.removeEventListener(e, on));
  }, []);
  const [level, setLevel] = useState(() => {
    try {
      return localStorage.getItem('cal-level') || '';
    } catch {
      return '';
    }
  });

  // підхоплюємо дані анкети, коли вони завантажились
  useEffect(() => {
    setGender(body.gender);
    setHeight(body.height ? String(body.height) : '');
    setWeight(body.weight ? String(body.weight) : '');
    setYear(body.year ? String(body.year) : '');
  }, [details]); // eslint-disable-line react-hooks/exhaustive-deps
  // вибір активності зберігаємо і в акаунті (однаково на всіх пристроях)
  useEffect(() => {
    if (!user) return;
    supabase.auth.getSession().then(({ data }) => {
      const m = data && data.session && data.session.user && data.session.user.user_metadata;
      if (m && m.cal_level) { setLevel(m.cal_level); try { localStorage.setItem('cal-level', m.cal_level); } catch { /* ignore */ } }
      if (m && m.cal_dyn != null) { try { localStorage.setItem('cal-dyn', m.cal_dyn ? '1' : '0'); } catch { /* ignore */ } setDynS(!!m.cal_dyn); }
      if (m && m.cal_lbm != null) { try { localStorage.setItem('cal-lbm', m.cal_lbm ? '1' : '0'); } catch { /* ignore */ } setLbmOn(!!m.cal_lbm); }
      if (m && m.cal_adj != null) { try { localStorage.setItem('cal-adj', String(Number(m.cal_adj) || 0)); } catch { /* ignore */ } }
    });
  }, [user]);
  // рівень, збережений в анкеті, має пріоритет; якщо його там ще немає — дописуємо відомий
  useEffect(() => {
    if (!user || !details) return;
    if (details.cal_level) { setLevel(details.cal_level); try { localStorage.setItem('cal-level', details.cal_level); } catch { /* ignore */ } window.dispatchEvent(new Event('cal-goal')); }
    else if (level) supabase.from('student_details').upsert({ student_id: user.id, cal_level: level }).then(() => {}, () => {});
  }, [details && details.cal_level]); // eslint-disable-line react-hooks/exhaustive-deps
  // Налаштування калорій одразу пишемо на сервер (акаунт) і оновлюємо анкету, щоб на всіх пристроях і в тренера було те саме
  const pushCal = (data) => {
    if (!user) return;
    supabase.auth.updateUser({ data }).then(() => { if (refreshDetails) refreshDetails(); }, () => {});
    window.dispatchEvent(new Event('cal-goal'));
  };
  const pickLevel = (id) => {
    setLevel(id);
    try {
      localStorage.setItem('cal-level', id);
    } catch {
      /* ignore */
    }
    supabase.auth.updateUser({ data: { cal_level: id } }).catch(() => {});
    // і в анкеті — щоб тренер бачив активність учня
    if (user) supabase.from('student_details').upsert({ student_id: user.id, cal_level: id }).then(() => refreshDetails && refreshDetails(), () => {});
  };

  // мета в калоріях (схуднення / підтримка / набір): коефіцієнт до норми; зберігаємо в акаунті, з анкетою не пов'язана
  const [food, setFood] = useState(null);
  const [lifeInfo, setLifeInfo] = useState(null);
  const [goal, setGoal] = useState(readCalGoal);
  useEffect(() => {
    if (!user) return;
    supabase.auth.getSession().then(({ data }) => {
      const m = data && data.session && data.session.user && data.session.user.user_metadata;
      if (m && CAL_GOALS.some((g) => g.id === m.cal_goal)) {
        setGoal(m.cal_goal);
        try { localStorage.setItem('cal-goal', m.cal_goal); } catch { /* ignore */ }
      }
    });
  }, [user]);
  const pickGoal = (id) => {
    setGoal(id);
    try { localStorage.setItem('cal-goal', id); } catch { /* ignore */ }
    window.dispatchEvent(new Event('cal-goal'));
    pushCal({ cal_goal: id });
  };

  const save = async () => {
    const h = num(height, 80, 250);
    const w = num(weight, 20, 400);
    const y = num(year, 1920, new Date().getFullYear());
    if (!gender || !h || !w || !y) {
      setErr(t('cal.fill'));
      return;
    }
    setBusy(true);
    setErr('');
    const { error } = await supabase.from('student_details').upsert({ student_id: user.id, gender, height_cm: h, weight_kg: w, birth_year: y, updated_at: new Date().toISOString() });
    setBusy(false);
    if (error) {
      setErr(t('ob.saveError') + ' [' + (error.code || '') + ' ' + (error.message || '') + ']');
      return;
    }
    await refreshDetails();
    window.dispatchEvent(new Event('cal-goal'));
    setEditing(false);
  };

  if (!sectionOpen('calories')) return <Locked section="calories" title={t('cal.title')} />;

  const fmt = (n) => Math.round(n).toLocaleString(locale);
  const base = ok ? bmr(body) : 0;
  const life = readLife();
  const calc = ok ? calcTdee({ ...(details || {}), cal_level: level }) : null;
  const tdee = calc && calc.total > 0 ? calc.total : 0;
  useDynPlan(body.weight);
  const tot = myTotals(dayStr());
  const week = dyn && dynOk && ok ? weekDays(dayStr()).map((d) => ({ d, p: dayPlan({ ...(details || {}), cal_level: level }, d) })) : [];
  const wvals = week.map((x) => (x.p ? x.p.kcal : 0));
  const wmax = week.length ? Math.max(...wvals, 1) : 1;
  const wmin = week.length ? Math.min(...wvals) * 0.9 : 0;
  const hasLean = !!(lastMeasure() && body.gender && body.height && leanMass(body.gender, body.height, body.weight));
  const toggleLbm = () => { const v = !lbmOn; setLbmOn(v); writeLbm(v); pushCal({ cal_lbm: v }); };
  const toggleDyn = () => { const v = !dyn; setDynS(v); writeDyn(v); pushCal({ cal_dyn: v }); };
  const cal2 = ok ? calibrate() : null;
  const adjNow = calc ? calc.adj : 0;
  const diff = cal2 && cal2.ready && calc ? cal2.actual - (calc.total - adjNow) : 0;
  const applyAdj = (n) => { const v = Math.max(-400, Math.min(400, Math.round(n / 10) * 10)); writeCalAdj(v); pushCal({ cal_adj: v }); };
  const target = tdee ? goalValue(tdee, base, goal) : 0;
  const mac = target && body.weight ? macros(target, body.weight, goal, body.lbm) : [];
  const gIdx = CAL_GOALS.findIndex((g) => g.id === goal);

  return (
    <main className="page cal-page">
      <TopBar title={t('cal.title')} />

      {(!ok || editing) && (
        <section className="card stack">
          <h2 className="h2">{t('cal.dataTitle')}</h2>
          <p className="muted small">{t('cal.dataHint')}</p>
          <div className="gender-row" role="group" aria-label={t('ob.gender.label')}>
            {['male', 'female'].map((g) => (
              <button type="button" key={g} className={'gender-btn' + (gender === g ? ' active' : '')} aria-pressed={gender === g} onClick={() => setGender(g)}>
                {t(`ob.gender.${g}`)}
              </button>
            ))}
          </div>
          <input className="field" inputMode="numeric" value={year} placeholder={t('ob.birthYear')} onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))} />
          <input className="field" inputMode="decimal" value={height} placeholder={t('ob.height')} onChange={(e) => setHeight(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))} />
          <input className="field" inputMode="decimal" value={weight} placeholder={t('ob.weight')} onChange={(e) => setWeight(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))} />
          {err && <p className="error" role="alert">{err}</p>}
          <button type="button" className="btn-primary" disabled={busy} onClick={save}>{t('cal.save')}</button>
        </section>
      )}

      {ok && !editing && (
        <>
          <section className="card stack">
            <h2 className="h2">{tdee > 0 ? t('cal.dayTitle') : t('cal.baseTitle')}</h2>
            <div className="row between cal-top">
              <span className="muted">{tdee > 0 ? t(`cal.goalLabel.${goal}`) : t('cal.baseHint')}</span>
              <b className="cal-num">{fmt(tdee > 0 ? target : base)} {t('cal.unit')}</b>
            </div>
            {tdee > 0 && <span className="muted small">{t('cal.base')}: {fmt(base)} {t('cal.unit')}</span>}
            <button type="button" className="btn-ghost btn-small" onClick={() => setEditing(true)}>{t('cal.edit')}</button>
          </section>

          <section className="card stack">
            <h2 className="h2">{t('cal.lifeTitle')}</h2>
            <VCar count={life.opts.length} index={life.opts.findIndex((o) => o.id === level)} label={t('cal.lifeTitle')} onSettle={(i) => life.opts[i] && life.opts[i].id !== level && pickLevel(life.opts[i].id)}>
              {(i) => <LifeOption o={life.opts[i]} on={level === life.opts[i].id} locale={locale} onPick={pickLevel} onInfo={(o) => setLifeInfo(o)} />}
            </VCar>
            <span className="muted small">{t('life.info.press')}</span>
            {level && !life.opts.some((o) => o.id === level) && <p className="muted small">{t('cal.legacyHint')}</p>}
          </section>

          <section className="card stack">
            <h2 className="h2">{t('cal.moveTitle')}</h2>
            <div className="row between"><span>{t('cal.stepsAvg')}</span><b className="cal-val">{Math.round(dayAvgSteps()).toLocaleString(locale)}</b></div>
            <div className="row between"><span>{t('cal.trainWeek')}</span><b className="cal-val">{tot.sets} {t('wk.sets')} · {tot.min} {t('wk.min')}</b></div>
            <span className="muted small">{tot.steps || tot.sets || tot.min ? t('cal.autoHint') : t('cal.noLog')}</span>
            <span className="muted small">{t('cal.stepsHint')}</span>
          </section>

          {tdee > 0 && (
            <section className="card stack">
              {dynOk ? (
                <div className="row between">
                  <span><b>{t('dyn.title')}</b><br /><span className="muted small">{t('dyn.hint')}</span></span>
                  <button type="button" className={'sw' + (dyn ? ' on' : '')} role="switch" aria-checked={dyn} aria-label={t('dyn.title')} onClick={toggleDyn}><i /></button>
                </div>
              ) : <FeatureLock id="dyn" />}
              {dyn && dynOk && week.length > 0 && (
                <>
                  <div className="dyn-bars" aria-hidden="true">
                    {week.map((x) => <i key={x.d} className={x.p && x.p.kind === 'train' ? 't' : ''} style={{ height: 25 + (((x.p ? x.p.kcal : 0) - wmin) / Math.max(1, wmax - wmin)) * 75 + '%' }} />)}
                  </div>
                  <div className="dyn-lab">{week.map((x) => <span key={x.d}>{new Date(x.d + 'T12:00:00').toLocaleDateString(locale, { weekday: 'short' })}</span>)}</div>
                  <span className="muted small">{t('dyn.avg', { n: fmt(week[0].p ? week[0].p.gv : 0) })}</span>
                </>
              )}
            </section>
          )}

          <section className="card stack">
            <div className="row between">
              <span><b>{t('body.title')}</b><br /><span className="muted small">{t('body.calHint')}</span></span>
              <Link to="/body" className="btn-ghost btn-small">{t('body.open')}</Link>
            </div>
            {hasLean && (
              <div className="row between">
                <span><b>{t('body.lbmTitle')}</b><br /><span className="muted small">{t('body.lbmHint')}</span></span>
                <button type="button" className={'sw' + (lbmOn ? ' on' : '')} role="switch" aria-checked={lbmOn} aria-label={t('body.lbmTitle')} onClick={toggleLbm}><i /></button>
              </div>
            )}
          </section>

          <section className="card stack">
            <h2 className="h2">{t('cal.goalsTitle')}</h2>
            <VCar count={CAL_GOALS.length} index={gIdx} label={t('cal.goalsTitle')} onSettle={(i) => CAL_GOALS[i] && CAL_GOALS[i].id !== goal && pickGoal(CAL_GOALS[i].id)}>
              {(i) => {
                const g = CAL_GOALS[i];
                return (
                  <button type="button" className={'also-row chat-pick' + (goal === g.id ? ' on' : '')} onClick={() => pickGoal(g.id)} aria-pressed={goal === g.id}>
                    <span>
                      <b>{t(`cal.g.${g.id}`)}</b>
                      <br />
                      <span className="muted small">{t(`cal.g.${g.id}.d`)}</span>
                    </span>
                  </button>
                );
              }}
            </VCar>
          </section>

          {mac.length > 0 && (
            <section className="card stack">
              <h2 className="h2">{t('cal.macroTitle')}</h2>
              <div className="macro-row">
                {mac.map((m) => (
                  <button type="button" className={'macro macro-' + m.id} key={m.id} onClick={() => setFood({ id: m.id, g: m.g })}>
                    <span className="macro-ic">
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{MACRO_ICON[m.id]}</svg>
                    </span>
                    <span className="macro-pct">{m.pct}%</span>
                    <b className="macro-g">{m.g} <span>{t('cal.gram')}</span></b>
                    <span className="macro-name">{t(`cal.macro.${m.id}`)}</span>
                  </button>
                ))}
              </div>
              <span className="muted small">{t('cal.macroHint')} {t('food.tap')}</span>
            </section>
          )}

          {tdee > 0 && calc && (
            <section className="card stack">
              <h2 className="h2">{t('cal.resultTitle')}</h2>
              <div className="cal-seg" aria-hidden="true">
                {[['base', calc.base], ['home', calc.home], ['steps', calc.steps], ['train', calc.train]].map(([k, v]) => v > 0 && <i key={k} className={'seg-' + k} style={{ width: (v / (calc.base + calc.home + calc.steps + calc.train)) * 100 + '%' }} />)}
              </div>
              {[['base', t('cal.base'), calc.base], ['home', t('cal.home'), calc.home], ['steps', t('cal.stepsOver'), calc.steps], ['train', t('cal.train'), calc.train]].map(([k, lb, v]) => (calc.legacy && (k === 'steps' || k === 'train') ? null : (
                <div className="row between" key={k}>
                  <span><i className={'cal-dot2 seg-' + k} />{lb}</span>
                  <b className="cal-val">{k === 'base' ? '' : '+'}{fmt(v)} {t('cal.unit')}</b>
                </div>
              )))}
              {calc.adj !== 0 && (
                <div className="row between"><span><i className="cal-dot2 seg-adj" />{t('cal.adj')}</span><b className="cal-val">{calc.adj > 0 ? '+' : ''}{fmt(calc.adj)} {t('cal.unit')}</b></div>
              )}
              <div className="row between">
                <span>{t('cal.maintain')}</span>
                <b className="cal-val">{fmt(tdee)} {t('cal.unit')}</b>
              </div>
              {['lose', 'gain'].map((k) => (
                <div className="row between" key={k}>
                  <span>{t(`cal.goal.${k}`)}</span>
                  <b className="cal-val">{fmt(goalValue(tdee, base, k))} {t('cal.unit')}</b>
                </div>
              ))}
            </section>
          )}

          {tdee > 0 && cal2 && (
            <section className="card stack">
              <h2 className="h2">{t('cal.calTitle')}</h2>
              {!cal2.ready ? (
                <span className="muted small">{t('cal.calNeed', { f: Math.min(cal2.foodDays, 14), s: Math.min(cal2.span, 14) })}</span>
              ) : (
                <>
                  <span className="muted small">{t('cal.calText', { avg: fmt(cal2.avg), d: String(cal2.delta).replace('.', ',') })}</span>
                  <div className="row between"><span>{t('cal.calCalc')}</span><b className="cal-val">{fmt(calc.total - adjNow)}</b></div>
                  <div className="row between"><span>{t('cal.calActual')}</span><b className="cal-val">{fmt(cal2.actual)}</b></div>
                  {Math.abs(diff) >= 30 ? (
                    <>
                      <p className="tw-warn">{t('cal.calAsk', { n: (diff > 0 ? '+' : '') + Math.round(diff / 10) * 10 })}</p>
                      <button type="button" className="btn-primary" onClick={() => applyAdj(diff)}>{t('cal.calApply')}</button>
                    </>
                  ) : <span className="muted small">{t('cal.calOk')}</span>}
                </>
              )}
              {adjNow !== 0 && <button type="button" className="btn-ghost btn-small" onClick={() => applyAdj(0)}>{t('cal.calReset')}</button>}
            </section>
          )}
          <p className="muted small">{t('cal.disclaimer')}</p>
        </>
      )}
      <MacroSheet sel={food} onClose={() => setFood(null)} />
      <LifeInfoSheet
        sel={lifeInfo ? { title: (lifeInfo.title || {})[locale] || (lifeInfo.title || {}).uk, hint: (lifeInfo.hint || {})[locale] || (lifeInfo.hint || {}).uk, k: lifeInfo.k } : null}
        base={base}
        weight={body.weight}
        set={life.set}
        onClose={() => setLifeInfo(null)}
      />
    </main>
  );
}
