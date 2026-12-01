import { useEffect, useRef, useState } from 'react';
import TopBar from '../components/TopBar.jsx';
import Locked from '../components/Locked.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent } from '../lib/content.jsx';
import { supabase } from '../lib/supabase.js';
import { MACRO_ICON } from '../lib/macroIcons.jsx';
import MacroSheet from '../components/MacroSheet.jsx';
import { LEVELS, CAL_GOALS, bmr, bodyOf, complete, round10, goalValue, readCalGoal, macros } from '../lib/calories.js';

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
      if (m && m.cal_level && LEVELS.some((l) => l.id === m.cal_level)) setLevel(m.cal_level);
    });
  }, [user]);
  // рівень, збережений в анкеті, має пріоритет; якщо його там ще немає — дописуємо відомий
  useEffect(() => {
    if (!user || !details) return;
    if (details.cal_level && LEVELS.some((l) => l.id === details.cal_level)) setLevel(details.cal_level);
    else if (level && LEVELS.some((l) => l.id === level)) supabase.from('student_details').upsert({ student_id: user.id, cal_level: level }).then(() => {}, () => {});
  }, [details && details.cal_level]); // eslint-disable-line react-hooks/exhaustive-deps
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
    supabase.auth.updateUser({ data: { cal_goal: id } }).catch(() => {});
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
    setEditing(false);
  };

  if (!sectionOpen('calories')) return <Locked section="calories" title={t('cal.title')} />;

  const fmt = (n) => Math.round(n).toLocaleString(locale);
  const base = ok ? bmr(body) : 0;
  const lv = LEVELS.find((l) => l.id === level);
  const tdee = lv && ok ? base * lv.k : 0;
  const target = tdee ? goalValue(tdee, base, goal) : 0;
  const mac = target && body.weight ? macros(target, body.weight, goal) : [];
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
            <h2 className="h2">{t('cal.activityTitle')}</h2>
            <VCar count={LEVELS.length} index={LEVELS.findIndex((l) => l.id === level)} label={t('cal.activityTitle')} onSettle={(i) => LEVELS[i] && LEVELS[i].id !== level && pickLevel(LEVELS[i].id)}>
              {(i) => {
                const l = LEVELS[i];
                return (
                  <button type="button" className={'also-row chat-pick' + (level === l.id ? ' on' : '')} onClick={() => pickLevel(l.id)} aria-pressed={level === l.id}>
                    <span>
                      <b>{t(`cal.lv.${l.id}`)}</b>
                      <br />
                      <span className="muted small">{t(`cal.lv.${l.id}.d`)}</span>
                    </span>
                  </button>
                );
              }}
            </VCar>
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

          {tdee > 0 && (
            <section className="card stack">
              <h2 className="h2">{t('cal.resultTitle')}</h2>
              <div className="row between">
                <span>{t('cal.base')}</span>
                <b className="cal-val">{fmt(base)} {t('cal.unit')}</b>
              </div>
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
          <p className="muted small">{t('cal.disclaimer')}</p>
        </>
      )}
      <MacroSheet sel={food} onClose={() => setFood(null)} />
    </main>
  );
}
