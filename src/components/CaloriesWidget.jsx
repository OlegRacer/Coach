import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { supabase } from '../lib/supabase.js';
import { LEVELS, bmr, bodyOf, complete, goalValue, readCalGoal } from '../lib/calories.js';

// Іконки рівнів активності (від найменшої до найбільшої)
const LV_ICON = {
  sedentary: <path d="M5 18h14M8 18v-4a4 4 0 0 1 8 0v4" />,
  light: <><circle cx="12" cy="6" r="2.5" /><path d="M12 9v6l-3 5M12 15l3 5" /></>,
  moderate: <><circle cx="13" cy="5" r="2.5" /><path d="M13 8l-3 5 4 2 1 5M10 13l-4 1" /></>,
  high: <path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12" />,
  extra: <path d="M13 3L6 13h5l-1 8 8-11h-5z" />
};

// Велика плитка «Калорії»: денна норма (формула Міффліна — Сан Жеора) і швидкий вибір активності.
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

  const pick = (id) => {
    try {
      localStorage.setItem('cal-level', id);
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event('cal-level'));
    supabase.auth.updateUser({ data: { cal_level: id } }).catch(() => {});
    if (user) supabase.from('student_details').upsert({ student_id: user.id, cal_level: id }).then(() => refreshDetails && refreshDetails(), () => {});
  };

  const base = ok ? bmr(body) : 0;
  const [goal, setGoal] = useState(readCalGoal);
  useEffect(() => {
    const on = () => setGoal(readCalGoal());
    window.addEventListener('cal-goal', on);
    window.addEventListener('focus', on);
    return () => { window.removeEventListener('cal-goal', on); window.removeEventListener('focus', on); };
  }, []);
  const value = ok ? (lv ? goalValue(base * lv.k, base, goal) : goalValue(base, base, 'maintain')) : 0;
  return (
    <section className="card cw-card cw-cal" aria-label={t('cw.title')}>
      <div className="cw-head">
        <h2 className="cw-title">{t('cw.title')}</h2>
        <Link to="/calories" className="cw-round" aria-label={t('cw.open')}>
          <Icon name="chevron" size={20} />
        </Link>
      </div>
      {ok ? (
        <>
          <div className="cw-num">
            <b>{value.toLocaleString(locale)}</b>
            <span>{t('cw.unitDay')}</span>
          </div>
          <div className="cw-levels" role="group" aria-label={t('cw.activity')}>
            {LEVELS.map((l) => (
              <button type="button" key={l.id} className={'cw-lv' + (l.id === level ? ' on' : '')} aria-pressed={l.id === level} aria-label={t(`cal.lv.${l.id}`)} onClick={() => pick(l.id)}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{LV_ICON[l.id]}</svg>
              </button>
            ))}
          </div>
          {!lv && <p className="cw-hint">{t('cw.pickLevel')}</p>}
        </>
      ) : (
        <Link to="/calories" className="cw-empty">
          {t('cw.noData')}
        </Link>
      )}
    </section>
  );
}
