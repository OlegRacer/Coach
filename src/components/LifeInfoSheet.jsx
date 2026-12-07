import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import useScrollLock from '../lib/useScrollLock.js';
import useSheetDrag from '../lib/useSheetDrag.js';
import { useI18n } from '../i18n/index.jsx';

// Що закладено у варіант «Робота й побут»: коефіцієнт, скільки він додає до базового обміну, базові кроки та ккал за кроки понад базу.
// sel = { title, hint, k } або null; base — базовий обмін (ккал), weight — вага (кг), set = { step_kcal, base_steps }.
export default function LifeInfoSheet({ sel, base, weight, set, onClose }) {
  const { t, locale } = useI18n();
  const last = useRef(sel);
  if (sel) last.current = sel;
  const cur = last.current;
  const open = !!sel;
  useScrollLock(open);
  const [sheetRef, drag] = useSheetDrag(open, onClose);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!cur) return null;
  const fmt = (n) => Math.round(n).toLocaleString(locale);
  const k = Number(cur.k) || 1;
  const home = base * (k - 1);
  const perKg = Number(set.step_kcal) || 0;
  const per1000 = perKg * (weight || 0);
  const rows = [
    [t('life.info.k'), String(k).replace('.', ',')],
    base ? [t('life.info.base'), `${fmt(base)} ${t('cal.unit')}`] : null,
    base ? [t('life.info.home'), `+${fmt(home)} ${t('cal.unit')}`] : null,
    [t('life.info.baseSteps'), fmt(set.base_steps)],
    [t('life.info.perKg'), `${String(perKg).replace('.', ',')} ${t('cal.unit')}`],
    per1000 ? [t('life.info.per1000'), `+${fmt(per1000)} ${t('cal.unit')}`] : null
  ].filter(Boolean);
  return createPortal(
    <div className={'sheet-root' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={cur.title} style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}>
        <div className="sheet-head">
          <span className="sheet-grab" aria-hidden="true" />
        </div>
        <div className="sheet-body macro-food">
          <h2 className="h2">{cur.title}</h2>
          {cur.hint && <p className="muted small">{cur.hint}</p>}
          <div className="macro-food-list">
            {rows.map(([lb, v]) => (
              <div className="macro-food-row" key={lb}>
                <span className="macro-food-name">{lb}</span>
                <span className="macro-food-g"><b>{v}</b></span>
              </div>
            ))}
          </div>
          <p className="muted small">{t('life.info.note')}</p>
        </div>
      </div>
    </div>,
    document.body
  );
}
