import { createPortal } from 'react-dom';
import Icon from '../components/Icon.jsx';
import { useI18n } from '../i18n/index.jsx';
import useScrollLock from '../lib/useScrollLock.js';
import useSheetDrag from '../lib/useSheetDrag.js';

// Нижнє вікно «Додати» для звичайного розділу: замість випадного меню біля «+». Той самий вигляд, що в діалогу вибору вправи.
export default function AddSheet({ open, onClose, onNew, onNewSub, busy }) {
  const { t } = useI18n();
  useScrollLock(open);
  const [sheetRef, drag] = useSheetDrag(open, onClose);
  const go = (fn) => () => { onClose(); fn(); };
  return createPortal(
    <div className={'sheet-root' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={t('content.add')} style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}>
        <div className="sheet-head"><span className="sheet-grab" aria-hidden="true" /></div>
        <div className="sheet-body macro-food wk-sheet">
          <h2 className="h2">{t('content.add')}</h2>
          <button type="button" className="tp-addtile" disabled={busy} onClick={go(onNew)}>
            <span className="tp-addic"><Icon name="barbell" size={26} /></span>
            <b>{t('content.addExercise')}</b>
          </button>
          <button type="button" className="tp-addtile" disabled={busy} onClick={go(onNewSub)}>
            <span className="tp-addic"><Icon name="anatomy" size={26} /></span>
            <b>{t('content.addSubsectionShort')}</b>
          </button>
          <button type="button" className="btn-primary" onClick={onClose}>{t('ob.finish')}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
