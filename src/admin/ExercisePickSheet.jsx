import { useState } from 'react';
import { createPortal } from 'react-dom';
import PlanPicker from './PlanPicker.jsx';
import { supabase } from '../lib/supabase.js';
import { useI18n } from '../i18n/index.jsx';
import { useContent } from '../lib/content.jsx';
import useScrollLock from '../lib/useScrollLock.js';
import useSheetDrag from '../lib/useSheetDrag.js';

// Діалог вибору вправи для «Програми тренувань» розділу: плитки як в інших меню, вправа додається в програму одним тапом.
export default function ExercisePickSheet({ open, onClose, sid, onNew, onNewSub }) {
  const { t } = useI18n();
  const { section, chainOf, reload } = useContent();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useScrollLock(open);
  const [sheetRef, drag] = useSheetDrag(open, onClose);
  const sec = section(sid);
  const list = (sec && sec.program_exercises) || [];
  const root = (chainOf(sid)[0] || {}).id;
  const add = async (e) => {
    if (busy) return;
    setBusy(true);
    const { error } = await supabase.from('content_sections').update({ program_exercises: [...list, e.id], updated_at: new Date().toISOString() }).eq('id', sid);
    setBusy(false);
    setErr(error ? `${error.code || ''} ${error.message || ''}`.trim() : '');
    if (!error) reload();
  };
  return createPortal(
    <div className={'sheet-root' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={t('content.programAdd')} style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}>
        <div className="sheet-head"><span className="sheet-grab" aria-hidden="true" /></div>
        <div className="sheet-body macro-food wk-sheet">
          <h2 className="h2">{t('content.programAdd').replace(/…$/, '')}{list.length > 0 ? ` · ${list.length}` : ''}</h2>
          {open && (
            <PlanPicker
              hideEmpty
              onPick={add}
              canSection={(x) => (chainOf(x.id)[0] || {}).id === root}
              canExercise={(e) => e.section_id !== sid && !list.includes(e.id)}
            />
          )}
          {err && <p className="err" role="alert">{err}</p>}
          <div className="row">
            <button type="button" className="btn-ghost" onClick={() => { onClose(); onNew(); }}>+ {t('content.addExercise')}</button>
            <button type="button" className="btn-ghost" onClick={() => { onClose(); onNewSub(); }}>+ {t('content.addSubsectionShort')}</button>
          </div>
          <button type="button" className="btn-primary" onClick={onClose}>{t('ob.finish')}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
