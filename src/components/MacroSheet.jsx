import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import useScrollLock from '../lib/useScrollLock.js';
import useSheetDrag from '../lib/useSheetDrag.js';
import { useI18n } from '../i18n/index.jsx';
import { FOODS, gramsFor } from '../lib/foods.js';
import { dayStr, getDay, useDiaryTick } from '../lib/diary.js';

const MK = { protein: 'p', fat: 'f', carbs: 'c' };

// Меню з БЖВ: скільки грамів продуктів потрібно, щоб набрати норму білків / жирів / вуглеводів.
// sel = { id: 'protein'|'fat'|'carbs', g: число } або null.
export default function MacroSheet({ sel, onClose }) {
  const { t } = useI18n();
  useDiaryTick();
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
  const list = FOODS[cur.id] || [];
  const k = MK[cur.id];
  const eatenList = getDay(dayStr()).f.filter((e) => (e[k] || 0) > 0).sort((a, b) => b[k] - a[k]);
  const sum = eatenList.reduce((x, e) => x + e[k], 0);
  const left = Math.max(0, Math.round(cur.g - sum));
  return createPortal(
    <div className={'sheet-root' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={t(`cal.macro.${cur.id}`)} style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}>
        <div className="sheet-head">
          <span className="sheet-grab" aria-hidden="true" />
        </div>
        <div className="sheet-body macro-food">
          <h2 className="h2">{t(`cal.macro.${cur.id}`)}: {sum} / {cur.g} {t('cal.gram')}</h2>
          <p className="muted small">{t('food.todayHint')}</p>
          <div className="macro-food-list">
            {eatenList.length === 0 && <p className="muted">{t('food.todayNone')}</p>}
            {eatenList.map((e) => (
              <div className="macro-food-row" key={e.id}>
                <span className="macro-food-name">{e.name || '—'}<small className="muted">{e.kcal} {t('cal.unit')}</small></span>
                <span className="macro-food-g"><b>{e[k]} {t('cal.gram')}</b></span>
              </div>
            ))}
          </div>
          {left > 0 && <p className="muted small" style={{ marginTop: 16 }}>{t('food.leftHint', { n: left })}</p>}
          <div className="macro-food-list">
            {left > 0 && list.map((f) => {
              const g = gramsFor(left, f.per);
              const raw = f.piece ? g / f.piece : 0;
              const pcs = raw >= 5 ? Math.round(raw) : Math.round(raw * 10) / 10;
              return (
                <div className="macro-food-row" key={f.id}>
                  <span className="macro-food-name">
                    {t(`food.${f.id}`)}
                    <small className="muted">{t('food.per100', { n: f.per })}</small>
                  </span>
                  <span className="macro-food-g">
                    <b>{g} {t('cal.gram')}</b>
                    {pcs > 0 && <small className="muted">≈ {pcs} {t(f.id === 'oliveOil' ? 'food.tbsp' : 'food.pcs')}</small>}
                  </span>
                </div>
              );
            })}
          </div>
          <span className="muted small">{t('food.note')}</span>
        </div>
      </div>
    </div>,
    document.body
  );
}
