import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL } from '../lib/content.jsx';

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
    <div className={'wp-glass wk-card' + (locked ? ' wk-locked' : '')}>
      <div className="wk-top">
        <span className={'wk-lv ' + p.level}>{t('tp.lv.' + p.level)}</span>
        {p.assigned && <span className="wk-tag">{t('tp.individual')}</span>}
        <span className="wk-sp" />
        <span className="muted small">{meta}</span>
      </div>
      <b className="wk-title">{p.title}</b>
      {locked ? (
        <>
          <span className="wk-lock">🔒 {t('tp.inSection', { n: sec ? L(sec.title) : '' })}</span>
          <Link to={`/section/${p.section_id}`} className="btn-ghost wk-btn">{t('tp.howOpen')}</Link>
        </>
      ) : (
        <>
          {plan && done > 0 && <span className="muted small">{t('wp.progress', { a: done, b: p.n })}</span>}
          <button type="button" className="btn-primary wk-btn" onClick={go}>{plan ? (done ? t('tp.continue') : t('tp.openProgram')) : '▶ ' + t('tp.start')}</button>
        </>
      )}
    </div>
  );
}
