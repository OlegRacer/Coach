import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { MACRO_ICON } from '../lib/macroIcons.jsx';
import MacroSheet from '../components/MacroSheet.jsx';
import FoodSheet from './FoodSheet.jsx';
import { dayStr, foodTotals, useDiaryTick } from '../lib/diary.js';
import { dayPlan, goalsFor } from '../lib/goals.js';
import { useDynPlan } from '../lib/dyn.js';
import { bmr, ownBody as bodyOf, complete, goalValue, macros, readCalGoal, calcTdee, refreshLife } from '../lib/calories.js';

const MK = { protein: 'p', fat: 'f', carbs: 'c' };

// Велика плитка «Калорії»: денна норма (формула Міффліна — Сан Жеора) і БЖВ у грамах та відсотках.
export default function CaloriesWidget() {
  const { t, locale } = useI18n();
  const { user, details, refreshDetails } = useAuth();
  const body = bodyOf(details);
  const ok = complete(body);
  useEffect(() => { refreshLife(); }, []);
  const base = ok ? bmr(body) : 0;
  const [goal, setGoal] = useState(readCalGoal);
  const [, setTk] = useState(0);
  useEffect(() => {
    const on = () => { setGoal(readCalGoal()); setTk((x) => x + 1); };
    window.addEventListener('work-change', on);
    window.addEventListener('cal-goal', on);
    window.addEventListener('focus', on);
    return () => { window.removeEventListener('cal-goal', on); window.removeEventListener('work-change', on); window.removeEventListener('focus', on); };
  }, []);
  const calc = ok ? calcTdee(details) : null;
  useDynPlan(body.weight);
  const dp = ok ? dayPlan(details, dayStr()) : null;
  const value0 = ok ? (calc && calc.total > 0 ? goalValue(calc.total, base, goal) : goalValue(base, base, 'maintain')) : 0;
  const value = dp ? dp.kcal : value0;
  const [food, setFood] = useState(null);
  const [add, setAdd] = useState(false);
  useDiaryTick();
  const today = dayStr();
  const eaten = foodTotals(today);
  const mac = dp ? dp.mac : ok && body.weight ? macros(value, body.weight, goal, body.lbm) : [];
  return (
    <section className="card cw-card cw-cal cw-tap" aria-label={t('cw.title')} onClick={(e) => { if (!e.target.closest('button, a, [role="dialog"], .sheet-root')) setAdd(true); }}>
      <div className="cw-head">
        <h2 className="cw-title">{t('cw.title')}</h2>
        <div className="cw-acts">
          <button type="button" className="cw-round" aria-label={t('food.add')} onClick={() => setAdd(true)}>
            <Icon name="plus" size={20} />
          </button>
          <Link to="/diary" className="cw-round" aria-label={t('diary.title')}>
            <Icon name="calendar" size={20} />
          </Link>
          <Link to="/calories" className="cw-round" aria-label={t('cw.open')}>
            <Icon name="chevron" size={20} />
          </Link>
        </div>
      </div>
      {ok ? (
        <>
          <div className="cw-num">
            <b>{value.toLocaleString(locale)}</b>
            <span>{t('cw.unitDay')}</span>
          </div>
          {dp && dp.kind !== 'flat' && (
            <div className={'cw-dyn ' + dp.kind}>
              {t(dp.kind === 'train' ? 'dyn.trainDay' : 'dyn.restDay', { n: (dp.delta > 0 ? '+' : '') + dp.delta })}
              {dp.planned && <small>{t('dyn.planned')}</small>}
            </div>
          )}
          {eaten.kcal > 0 && <div className="cw-eaten">{t('food.eaten', { n: eaten.kcal.toLocaleString(locale), goal: value.toLocaleString(locale) })}</div>}
          <div className="cw-macros" role="group" aria-label={t('cal.macroTitle')}>
            {mac.map((m) => (
              <button type="button" className={'cw-mc cw-mc-' + m.id} key={m.id} onClick={() => setFood({ id: m.id, g: m.g })}>
                <span className="cw-mc-ic">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-label={t(`cal.macro.${m.id}`)} role="img">{MACRO_ICON[m.id]}</svg>
                  <small>{m.pct}%</small>
                </span>
                <span className="cw-mc-t">
                  <b>{m.g} <i>{t('cal.gram')}</i></b>
                  <small>{Math.round(eaten[MK[m.id]] || 0)} {t('cal.gram')}</small>
                </span>
              </button>
            ))}
          </div>
          {!(calc && calc.total > 0) && <Link to="/calories" className="cw-hint">{t('cw.pickLevel')}</Link>}
        </>
      ) : (
        <Link to="/calories" className="cw-empty">
          {t('cw.noData')}
        </Link>
      )}
      <MacroSheet sel={food} onClose={() => setFood(null)} />
      <FoodSheet open={add} day={today} goals={goalsFor(details, today)} onClose={() => setAdd(false)} />
    </section>
  );
}
