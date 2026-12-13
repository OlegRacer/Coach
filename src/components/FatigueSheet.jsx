import { useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n/index.jsx';
import { fatigueOn, setFatigue } from '../lib/fatigue.js';

// Швидка оцінка втоми за сьогодні: від 1 (свіжо) до 10 (виснажений).
export default function FatigueSheet({ onClose }) {
  const { t } = useI18n();
  const [v, setV] = useState(fatigueOn());
  const save = () => { setFatigue(v); onClose(); };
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
          <p className="muted">{t('tw.fatHint')}</p>
          <div className="wp-rpe">{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <button key={n} type="button" className={v === n ? 'on' : ''} onClick={() => setV(v === n ? 0 : n)}>{n}</button>)}</div>
          <div className="row between"><span className="muted small">{t('tw.fatLow')}</span><span className="muted small">{t('tw.fatHigh')}</span></div>
        </div>
        <div className="ob-foot">
          <button type="button" className="btn-primary" onClick={save}>{v ? t('sa.save') : t('tw.fatClear')}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
