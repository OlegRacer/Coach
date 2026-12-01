import { useState } from 'react';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { complete, bodyOf } from '../lib/calories.js';
import { daysSinceWeight, useDiaryTick, dayStr } from '../lib/diary.js';
import WeightSheet from './WeightSheet.jsx';

const KEY = 'weight-later';

// Плашка на головній: раз на тиждень нагадуємо зважитись (після «Пізніше» — завтра).
export default function WeightPrompt() {
  const { t } = useI18n();
  const { user, details, needsOnboarding } = useAuth();
  useDiaryTick();
  const [open, setOpen] = useState(false);
  const [later, setLater] = useState(() => {
    try {
      return localStorage.getItem(KEY) === dayStr();
    } catch {
      return false;
    }
  });
  if (!user || needsOnboarding || !complete(bodyOf(details)) || later || daysSinceWeight() < 7) return <WeightSheet open={open} onClose={() => setOpen(false)} />;
  const snooze = () => {
    try {
      localStorage.setItem(KEY, dayStr());
    } catch {
      /* ignore */
    }
    setLater(true);
  };
  return (
    <>
      <section className="card push-remind" role="status">
        <div className="push-remind-text">
          <b>{t('weight.remind')}</b>
          <span className="muted small">{t('weight.remindSub')}</span>
        </div>
        <div className="push-remind-actions">
          <button type="button" className="btn-primary btn-small" onClick={() => setOpen(true)}>{t('weight.enter')}</button>
          <button type="button" className="btn-ghost btn-small" onClick={snooze}>{t('push.remind.later')}</button>
        </div>
      </section>
      <WeightSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
