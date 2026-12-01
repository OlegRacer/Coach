import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n/index.jsx';
import useScrollLock from '../lib/useScrollLock.js';
import useSheetDrag from '../lib/useSheetDrag.js';
import { addFood, removeFood, getDay, foodTotals, useDiaryTick } from '../lib/diary.js';

const n0 = (v) => {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

// Додати їжу вручну (ккал і БЖВ) + підсумок за день проти норми. Далі сюди підключимо ШІ.
export default function FoodSheet({ open, day, goals, onClose }) {
  const { t, locale } = useI18n();
  useDiaryTick();
  useScrollLock(open);
  const [sheetRef, drag] = useSheetDrag(open, onClose);
  const [f, setF] = useState({ name: '', kcal: '', p: '', f: '', c: '' });
  useEffect(() => { if (open) setF({ name: '', kcal: '', p: '', f: '', c: '' }); }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const auto = Math.round(4 * n0(f.p) + 9 * n0(f.f) + 4 * n0(f.c));
  const kcal = n0(f.kcal) || auto;
  const add = () => {
    if (!kcal) return;
    addFood({ day, name: f.name.trim(), kcal, p: n0(f.p), f: n0(f.f), c: n0(f.c) });
    setF({ name: '', kcal: '', p: '', f: '', c: '' });
  };
  const tot = foodTotals(day);
  const list = getDay(day).f.slice().reverse();
  const row = (id, label, v, g, unit) => (
    <div className="fd-bal" key={id}>
      <span>{label}</span>
      <b>{Math.round(v).toLocaleString(locale)}{g ? ` / ${Math.round(g).toLocaleString(locale)}` : ''} {unit}</b>
      {g > 0 && <i style={{ width: Math.min(100, (v / g) * 100) + '%' }} className={v > g * 1.1 ? 'over' : ''} />}
    </div>
  );
  return createPortal(
    <div className={'sheet-root' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={t('food.add')} style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}>
        <div className="sheet-head"><span className="sheet-grab" aria-hidden="true" /></div>
        <div className="sheet-body macro-food">
          <h2 className="h2">{t('food.add')}</h2>
          <div className="fd-bals">
            {row('k', t('food.kcal'), tot.kcal, goals.kcal, t('cw.unit'))}
            {row('p', t('cal.macro.protein'), tot.p, goals.protein, t('cal.gram'))}
            {row('f', t('cal.macro.fat'), tot.f, goals.fat, t('cal.gram'))}
            {row('c', t('cal.macro.carbs'), tot.c, goals.carbs, t('cal.gram'))}
          </div>
          <input className="fd-name" type="text" placeholder={t('food.name')} value={f.name} onChange={set('name')} maxLength={60} />
          <div className="fd-grid">
            <label><span>{t('food.kcal')}</span><input type="number" inputMode="decimal" min="0" placeholder={auto ? String(auto) : '0'} value={f.kcal} onChange={set('kcal')} /></label>
            <label><span>{t('cal.macro.protein')}</span><input type="number" inputMode="decimal" min="0" placeholder="0" value={f.p} onChange={set('p')} /></label>
            <label><span>{t('cal.macro.fat')}</span><input type="number" inputMode="decimal" min="0" placeholder="0" value={f.f} onChange={set('f')} /></label>
            <label><span>{t('cal.macro.carbs')}</span><input type="number" inputMode="decimal" min="0" placeholder="0" value={f.c} onChange={set('c')} /></label>
          </div>
          <button type="button" className="btn-primary fd-add" disabled={!kcal} onClick={add}>{t('food.addBtn')}</button>
          {list.length > 0 && (
            <>
              <h3 className="h3 drink-today">{t('food.today')}</h3>
              <div className="macro-food-list">
                {list.map((e) => (
                  <div className="macro-food-row" key={e.id}>
                    <span className="macro-food-name">
                      {e.name || t('food.meal')}
                      <small className="muted">{e.p} / {e.f} / {e.c} {t('cal.gram')} · {new Date(e.ts).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</small>
                    </span>
                    <span className="macro-food-g drink-row-r">
                      <b>{e.kcal} {t('cw.unit')}</b>
                      <button type="button" className="macro-x drink-del" aria-label={t('drink.remove')} onClick={() => removeFood(day, e.id)}>✕</button>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
