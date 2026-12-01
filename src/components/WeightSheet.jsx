import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { supabase } from '../lib/supabase.js';
import useScrollLock from '../lib/useScrollLock.js';
import useSheetDrag from '../lib/useSheetDrag.js';
import { addWeight, lastWeight, syncDiary } from '../lib/diary.js';

// Запис ваги (раз на тиждень): у щоденник і в анкету — норми калорій, БЖВ і води перераховуються.
export default function WeightSheet({ open, onClose }) {
  const { t } = useI18n();
  const { user, details, refreshDetails } = useAuth();
  useScrollLock(open);
  const [sheetRef, drag] = useSheetDrag(open, onClose);
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    const lw = lastWeight();
    setV(String((lw && lw.kg) || (details && details.weight_kg) || ''));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const kg = parseFloat(String(v).replace(',', '.'));
  const valid = Number.isFinite(kg) && kg >= 25 && kg <= 300;
  const save = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const r = Math.round(kg * 10) / 10;
    addWeight(r);
    if (user) {
      await supabase.from('student_details').upsert({ student_id: user.id, weight_kg: r, updated_at: new Date().toISOString() }).then(() => {}, () => {});
      if (refreshDetails) await refreshDetails();
      syncDiary(user);
    }
    setBusy(false);
    onClose();
  };
  return createPortal(
    <div className={'sheet-root' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={t('weight.title')} style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}>
        <div className="sheet-head"><span className="sheet-grab" aria-hidden="true" /></div>
        <div className="sheet-body macro-food">
          <h2 className="h2">{t('weight.title')}</h2>
          <p className="muted small">{t('weight.hint')}</p>
          <label className="drink-amt">
            <input type="number" inputMode="decimal" step="0.1" min="25" max="300" value={v} onChange={(e) => setV(e.target.value)} onFocus={(e) => e.target.select()} />
            <span>{t('weight.kg')}</span>
          </label>
          <button type="button" className="btn-primary fd-add" disabled={!valid || busy} onClick={save}>{t('weight.save')}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
