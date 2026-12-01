import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { MACRO_ICON } from '../lib/macroIcons.jsx';
import MacroSheet from '../components/MacroSheet.jsx';
import FoodSheet from './FoodSheet.jsx';
import { dayStr, foodTotals, useDiaryTick } from '../lib/diary.js';
import { goalsFor } from '../lib/goals.js';
import { LEVELS, bmr, bodyOf, complete, goalValue, macros, readCalGoal } from '../lib/calories.js';

// Велика плитка «Калорії»: денна норма (формула Міффліна — Сан Жеора) і БЖВ у грамах та відсотках.
export default function CaloriesWidget() {
  const { t, locale } = useI18n();
  const { user, details, refreshDetails } = useAuth();
  const body = bodyOf(details);
  const ok = complete(body);
  let stored = '';
  try {
    stored = localStorage.getItem('cal-level') || '';
  } catch {
    /* ignore */
  }
  const level = LEVELS.some((l) => l.id === (details && details.cal_level)) ? details.cal_level : LEVELS.some((l) => l.id === stored) ? stored : '';
  const lv = LEVELS.find((l) => l.id === level);

  const base = ok ? bmr(body) : 0;
  const [goal, setGoal] = useState(readCalGoal);
  useEffect(() => {
    const on = () => setGoal(readCalGoal());
    window.addEventListener('cal-goal', on);
    window.addEventListener('focus', on);
    return () => { window.removeEventListener('cal-goal', on); window.removeEventListener('focus', on); };
  }, []);
  const value = ok ? (lv ? goalValue(base * lv.k, base, goal) : goalValue(base, base, 'maintain')) : 0;
  const [food, setFood] = useState(null);
  const [add, setAdd] = useState(false);
  useDiaryTick();
  const today = dayStr();
  const eaten = foodTotals(today);
  const mac = ok && body.weight ? macros(value, body.weight, goal) : [];
  return (
    <section className="card cw-card cw-cal" aria-label={t('cw.title')}>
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
          {eaten.kcal > 0 && <div className="cw-eaten">{t('food.eaten', { n: eaten.kcal.toLocaleString(locale), goal: value.toLocaleString(locale) })}</div>}
          <div className="cw-macros" role="group" aria-label={t('cal.macroTitle')}>
            {mac.map((m) => (
              <button type="button" className={'cw-mc cw-mc-' + m.id} key={m.id} onClick={() => setFood({ id: m.id, g: m.g })}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-label={t(`cal.macro.${m.id}`)} role="img">{MACRO_ICON[m.id]}</svg>
                <span className="cw-mc-t">
                  <b>{m.g} <i>{t('cal.gram')}</i></b>
                  <small>{m.pct}%</small>
                </span>
              </button>
            ))}
          </div>
          {!lv && <Link to="/calories" className="cw-hint">{t('cw.pickLevel')}</Link>}
        </>
      ) : (
        <Link to="/calories" className="cw-empty">
          {t('cw.noData')}
        </Link>
      )}
      <MacroSheet sel={food} onClose={() => setFood(null)} />
      <FoodSheet open={add} day={today} goals={goalsFor(details)} onClose={() => setAdd(false)} />
    </section>
  );
}
