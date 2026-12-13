import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL } from '../lib/content.jsx';
import { sectionItems } from '../lib/wk.js';
import { estMin } from '../lib/workoutPlan.js';

// Картка програми тренера: рівень, назва, короткі дані, «Старт» або замок розділу.
export default function WkCard({ p, run }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const L = useL();
  const { isAdmin } = useAuth();
  const { section, sectionOpen } = useContent();
  const sec = p.section_id ? section(p.section_id) : null;
  const locked = !isAdmin && !p.assigned && !!p.section_id && !sectionOpen(p.section_id);
  const done = run ? Object.keys(run.done || {}).length : 0;
  const plan = p.kind === 'plan';
  const meta = plan ? `${t('tp.weeksN', { n: p.weeks })} · ${t('tp.workoutsN', { n: p.n })}` : p.min ? t('wp.minAbout', { n: p.min }) : '';
  const go = () => nav(plan ? `/wk/${p.id}` : `/workout/p/${p.id}~0`);
  return (
    <div className={'wp-glass tp-card' + (locked ? ' tp-locked' : '')}>
      <div className="tp-top">
        <span className={'tp-lv ' + p.level}>{t('tp.lv.' + p.level)}</span>
        {p.assigned && <span className="tp-tag">{t('tp.individual')}</span>}
        <span className="tp-sp" />
        <span className="muted small">{meta}</span>
      </div>
      <b className="tp-title">{p.title}</b>
      {locked ? (
        <>
          <span className="tp-lock">🔒 {t('tp.inSection', { n: sec ? L(sec.title) : '' })}</span>
          <Link to={`/section/${p.section_id}`} className="btn-ghost tp-btn">{t('tp.howOpen')}</Link>
        </>
      ) : (
        <>
          {plan && done > 0 && <span className="muted small">{t('wp.progress', { a: done, b: p.n })}</span>}
          <button type="button" className="btn-primary tp-btn" onClick={go}>{plan ? (done ? t('tp.continue') : t('tp.openProgram')) : '▶ ' + t('tp.start')}</button>
        </>
      )}
    </div>
  );
}

// Картка програми-розділу (розділ з галочкою «Програма тренувань»): «Старт» відкриває плеєр з вправами розділу.
export function SecProgCard({ sec }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const L = useL();
  const { exercisesOf, programExercisesOf } = useContent();
  const items = sectionItems(sec, [...exercisesOf(sec.id), ...programExercisesOf(sec.id)], (e) => L(e.title));
  const total = exercisesOf(sec.id).length + programExercisesOf(sec.id).length;
  const locked = !items.length && total > 0;
  if (!total) return null;
  const min = items.length ? estMin(items) : 0;
  return (
    <div className={'wp-glass tp-card' + (locked ? ' tp-locked' : '')}>
      <div className="tp-top">
        {sec.program_level && <span className={'tp-lv ' + sec.program_level}>{t('tp.lv.' + sec.program_level)}</span>}
        <span className="tp-sp" />
        <span className="muted small">{t('tp.exercisesN', { n: items.length || total })}{min ? ` · ${t('wp.minAbout', { n: min })}` : ''}</span>
      </div>
      <b className="tp-title">{L(sec.title)}</b>
      {locked ? (
        <>
          <span className="tp-lock">🔒 {t('tp.inSection', { n: L(sec.title) })}</span>
          <Link to={`/section/${sec.id}`} className="btn-ghost tp-btn">{t('tp.howOpen')}</Link>
        </>
      ) : (
        <button type="button" className="btn-primary tp-btn" onClick={() => nav(`/workout/c/${sec.id}`)}>▶ {t('tp.start')}</button>
      )}
    </div>
  );
}
