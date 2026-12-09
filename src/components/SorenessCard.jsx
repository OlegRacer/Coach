import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { pendingSore, pullSore, skipSore, useSore } from '../lib/soreness.js';
import ClassRateCard from './ClassRateCard.jsx';

// Картка на головній: через 2 дні після силового питаємо про крепатуру. Зникає після оцінки або «Пізніше».
export default function SorenessCard() {
  const { t } = useI18n();
  const { user } = useAuth();
  useSore();
  useEffect(() => {
    pullSore(user);
    // повернувся в додаток (наприклад, з пуша): перевіряємо, чи тренер не надіслав опитування
    const on = () => document.visibilityState === 'visible' && pullSore(user);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [user]);
  const p = pendingSore();
  if (!p) return <ClassRateCard />;
  return (
    <>
    <ClassRateCard />
    <div className="card sore-card">
      <i className="sore-ic" aria-hidden="true" />
      <Link to={p.ask ? '/soreness?ask=1' : '/soreness'} className="sore-main">
        <b>{t('sore.cardTitle')}</b>
        <span className="muted small">{p.ask ? t('sore.askSurvey') : t('sore.ask', { n: p.ago })}</span>
      </Link>
      <Link to="/soreness" className="btn-ghost btn-small">{t('sore.rate')}</Link>
      <button type="button" className="sore-x" aria-label={t('sore.later')} onClick={() => skipSore(p.wd)}>×</button>
    </div>
    </>
  );
}
