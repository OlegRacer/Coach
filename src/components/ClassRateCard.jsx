import { useEffect, useState } from 'react';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { answerRate, pendingRate, pullRate, skipRate, useRate } from '../lib/classRate.js';

// Картка на головній після пуша: «Як пройшов клас?» Шкала 0-10: 0 = не ходив (калорії не додаються).
export default function ClassRateCard() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [n, setN] = useState(null);
  useRate();
  useEffect(() => {
    pullRate(user);
    const on = () => document.visibilityState === 'visible' && pullRate(user);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [user]);
  const r = pendingRate();
  if (!r) return null;
  return (
    <div className="card stack rate-card">
      <b>{t('rate.title', { name: r.name })}</b>
      <span className="muted small">{t('rate.hint')}</span>
      <div className="chips" role="group" aria-label={t('rate.title', { name: r.name })}>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
          <button key={v} type="button" className={'chip' + (n === v ? ' active' : '')} aria-pressed={n === v} onClick={() => setN(v)}>{v === 0 ? t('rate.zero') : v}</button>
        ))}
      </div>
      <div className="row">
        <button type="button" className="btn-primary btn-small" disabled={n === null} onClick={() => { answerRate(user, r, n); setN(null); }}>{t('rate.save')}</button>
        <button type="button" className="btn-ghost btn-small" onClick={() => { skipRate(r); setN(null); }}>{t('sore.later')}</button>
      </div>
    </div>
  );
}
