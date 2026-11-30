import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { currentSubscription, isIosBrowserTab, pushSupported } from '../lib/push.js';

// Нагадування на головній: пуші не ввімкнені — після гіду просимо увімкнути (веде у профіль до перемикача).
// «Пізніше» відкладає на добу, далі на 2 дні; після 6 відкладень більше не набридає.
const KEY = 'push-remind';
const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || { n: 0, until: 0 };
  } catch {
    return { n: 0, until: 0 };
  }
};
const DAY = 24 * 60 * 60 * 1000;

export default function PushReminder() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { user, isAdmin, ready, needsOnboarding } = useAuth();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!ready || !user || needsOnboarding) return undefined;
    if (!pushSupported() || isIosBrowserTab()) return undefined;
    let tourDone = false;
    try {
      tourDone = !!localStorage.getItem(isAdmin ? 'tour-admin' : 'tour-student');
    } catch {
      /* ignore */
    }
    if (!tourDone) return undefined; // спочатку гід (у ньому останній крок — теж про пуші)
    const st = read();
    if (st.n >= 6 || Date.now() < st.until) return undefined;
    if (Notification.permission === 'denied') return undefined;
    let dead = false;
    const check = async () => {
      const sub = await currentSubscription();
      if (!dead) setShow(!(sub && Notification.permission === 'granted'));
    };
    const id = setTimeout(check, 2500);
    return () => {
      dead = true;
      clearTimeout(id);
    };
  }, [ready, user, isAdmin, needsOnboarding]);

  if (!show) return null;
  const later = () => {
    const st = read();
    try {
      localStorage.setItem(KEY, JSON.stringify({ n: st.n + 1, until: Date.now() + (st.n === 0 ? DAY : 2 * DAY) }));
    } catch {
      /* ignore */
    }
    setShow(false);
  };
  const go = () => navigate('/profile', { state: { focus: 'push' } });
  return (
    <section className="card push-remind" role="status">
      <div className="push-remind-text">
        <b>{t('push.remind.t')}</b>
        <span className="muted small">{t('push.remind.b')}</span>
      </div>
      <div className="push-remind-actions">
        <button type="button" className="btn-primary btn-small" onClick={go}>{t('push.remind.go')}</button>
        <button type="button" className="btn-ghost btn-small" onClick={later}>{t('push.remind.later')}</button>
      </div>
    </section>
  );
}
