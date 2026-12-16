import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n/index.jsx';
import useScrollLock from '../lib/useScrollLock.js';
import useSheetDrag from '../lib/useSheetDrag.js';

// Нижнє вікно «Вкладки розкладу»: вмикати/вимикати (БЖВ, щоденник, окремі тренери) і міняти порядок.
export default function SchedTabsSheet({ open, onClose, items, ordered, off, setOff, move, reset }) {
  const { t } = useI18n();
  useScrollLock(open);
  const [ref, drag] = useSheetDrag(open, onClose);
  const onCount = ordered.filter((k) => !off.includes(k)).length;
  return createPortal(
    <div className={'sheet-root' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" ref={ref} role="dialog" aria-modal="true" aria-label={t('st.edit')} style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}>
        <div className="sheet-head"><span className="sheet-grab" aria-hidden="true" /></div>
        <div className="sheet-body wk-sheet">
          <h2 className="h2">{t('st.edit')}</h2>
          <p className="muted small">{t('st.hint')}</p>
          {ordered.map((k, i) => {
            const on = !off.includes(k);
            const lock = on && onCount <= 1;
            return (
              <div key={k} className={'st-row' + (on ? '' : ' off')}>
                <span className="st-name">{items[k]}</span>
                <button type="button" className="icon-btn" aria-label="↑" disabled={i === 0} onClick={() => move(k, -1)}><span style={{ display: 'inline-flex', transform: 'rotate(-90deg)' }}><Icon name="arrow" size={18} /></span></button>
                <button type="button" className="icon-btn" aria-label="↓" disabled={i === ordered.length - 1} onClick={() => move(k, 1)}><span style={{ display: 'inline-flex', transform: 'rotate(90deg)' }}><Icon name="arrow" size={18} /></span></button>
                <button type="button" className={'sw' + (on ? ' on' : '')} role="switch" aria-checked={on} aria-label={items[k]} disabled={lock} onClick={() => setOff(k, on)}><i /></button>
              </div>
            );
          })}
          {onCount <= 1 && <p className="muted small">{t('st.lastOne')}</p>}
          <div className="row">
            <button type="button" className="btn-ghost" onClick={reset}>{t('st.reset')}</button>
            <button type="button" className="btn-primary" onClick={onClose}>{t('ob.finish')}</button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
