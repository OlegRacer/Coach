import { useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import LevelSwipe from './LevelSwipe.jsx';
import { useI18n } from '../i18n/index.jsx';
import { fatigueOn, setFatigue } from '../lib/fatigue.js';
import { levelColor } from '../lib/soreness.js';

// Оцінка втоми за сьогодні: 1 (свіжо) .. 10 (виснажений), та сама карусель, що в опитуванні крепатури.
export default function FatigueSheet({ onClose }) {
  const { t } = useI18n();
  const had = fatigueOn();
  const [v, setV] = useState(had || 5);
  const save = () => { setFatigue(v); onClose(); };
  const clear = () => { setFatigue(0); onClose(); };
  return createPortal(
    <div className="ob-root" role="dialog" aria-modal="true" aria-labelledby="fat-title">
      <div className="ob">
        <div className="ob-top">
          <button type="button" className="back" onClick={onClose} aria-label={t('ob.back')}><Icon name="back" size={22} /></button>
          <span className="ob-dots" />
          <span className="back-spacer" />
        </div>
        <div className="ob-body">
          <h1 id="fat-title" className="title">{t('tw.fatTitle')}</h1>
          <p className="muted">{t('fat.hint')}</p>
          <span className="muted small">{t('sore.swipe')}</span>
          <LevelSwipe value={v} onChange={setV} label={t('fat.now')} />
          <div className="row between ls-ends muted small"><span>{t('fat.none')}</span><span>{t('fat.hard')}</span></div>
          <span className="sore-chip" style={{ '--c': levelColor(v) }}>{v}</span>
          {had > 0 && <button type="button" className="link-btn" onClick={clear}>{t('tw.fatClear')}</button>}
        </div>
        <div className="ob-foot">
          <button type="button" className="btn-primary" onClick={save}>{t('sa.save')}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
