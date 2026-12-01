import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n/index.jsx';
import { DRINKS } from '../lib/waterPlan.js';

// Вибір напою (довге натискання на «+» у воді): кожен напій додає (або віднімає) воду за коефіцієнтом гідратації.
export default function DrinkSheet({ open, glass, entries, onPick, onRemove, onClose }) {
  const { t, locale } = useI18n();
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  const fmt = (n) => (n > 0 ? '+' : '') + n.toLocaleString(locale);
  return createPortal(
    <div className={'sheet-root' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={t('drink.title')}>
        <div className="sheet-head">
          <span className="sheet-grab" aria-hidden="true" />
          <button type="button" className="macro-x" aria-label="✕" onClick={onClose}>✕</button>
        </div>
        <div className="sheet-body macro-food">
          <h2 className="h2">{t('drink.title')}</h2>
          <p className="muted small">{t('drink.hint', { n: glass })}</p>
          <div className="drink-grid">
            {DRINKS.map((d) => (
              <button type="button" key={d.id} className={'drink' + (d.k < 0 ? ' neg' : '')} onClick={() => onPick(d)}>
                <b>{t(`drink.${d.id}`)}</b>
                <small>{fmt(Math.round(glass * d.k))} {t('water.ml')}</small>
              </button>
            ))}
          </div>
          {entries.length > 0 && (
            <>
              <h3 className="h3 drink-today">{t('drink.today')}</h3>
              <div className="macro-food-list">
                {entries.map((e) => (
                  <div className="macro-food-row" key={e.id}>
                    <span className="macro-food-name">
                      {t(`drink.${e.drink}`)}
                      <small className="muted">{new Date(e.ts).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</small>
                    </span>
                    <span className="macro-food-g drink-row-r">
                      <b>{fmt(e.ml)} {t('water.ml')}</b>
                      <button type="button" className="macro-x drink-del" aria-label={t('drink.remove')} onClick={() => onRemove(e)}>✕</button>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
          <span className="muted small">{t('drink.note')}</span>
        </div>
      </div>
    </div>,
    document.body
  );
}
