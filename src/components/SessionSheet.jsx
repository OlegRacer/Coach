import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import useScrollLock from '../lib/useScrollLock.js';
import useSheetDrag from '../lib/useSheetDrag.js';
import { useI18n } from '../i18n/index.jsx';
import { useL } from '../lib/content.jsx';
import { useEquipment } from '../lib/equipment.jsx';
import EquipIcon from './EquipIcon.jsx';

const addMin = (hm, min) => {
  const [h, m] = String(hm).split(':').map(Number);
  const x = (h * 60 + m + (Number(min) || 0)) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};
const href = (u) => (/^https?:\/\//i.test(u) ? u : 'https://' + u);

// Меню класу: час початку й кінця, тривалість, потрібний інвентар, студія з посиланням.
export default function SessionSheet({ s, trainers = [], studios = [], classes = [], onClose }) {
  const { t } = useI18n();
  const L = useL();
  const { byId } = useEquipment();
  const last = useRef(s);
  if (s) last.current = s;
  const cur = last.current;
  const open = !!s;
  useScrollLock(open);
  const [sheetRef, drag] = useSheetDrag(open, onClose);
  useEffect(() => {
    if (!open) return undefined;
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!cur) return null;
  const studio = studios.find((g) => g.id === cur.studio_id);
  const cls = classes.find((c) => c.id === cur.class_id);
  const trainer = trainers.find((x) => x.id === cur.trainer_id);
  const eq = ((cls && cls.equipment) || []).map((id) => byId[id]).filter(Boolean);
  const end = addMin(cur.start_time, cur.duration_min);
  const addr = (studio && studio.address) || cur.place || '';
  return createPortal(
    <div className={'sheet-root' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={cur.title} style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}>
        <div className="sheet-head"><span className="sheet-grab" aria-hidden="true" /></div>
        <div className="sheet-body ss-body">
          <h2 className="h2">{cur.title}</h2>
          {trainer && <p className="muted ss-sub">{trainer.name}</p>}
          <div className="ss-times">
            <div><small>{t('ss.start')}</small><b>{cur.start_time}</b></div>
            <div><small>{t('ss.end')}</small><b>{end}</b></div>
            <div><small>{t('ss.duration')}</small><b>{t('common.minutes', { n: cur.duration_min })}</b></div>
          </div>
          <div className="ss-block">
            <h3 className="h3">{t('ss.equipment')}</h3>
            {eq.length ? (
              <div className="ss-eq">
                {eq.map((e) => (
                  <span key={e.id} className="ss-eq-item"><EquipIcon item={e} size={24} />{L(e.name) || e.id}</span>
                ))}
              </div>
            ) : <p className="muted small">{t('ss.noEquipment')}</p>}
          </div>
          {(studio || addr) && (
            <div className="ss-block">
              <h3 className="h3">{t('ss.studio')}</h3>
              {studio && <p className="ss-studio">{studio.name}</p>}
              {addr && <p className="muted small">{addr}</p>}
              <div className="ss-links">
                {studio && studio.url && <a className="btn-primary btn-small" href={href(studio.url)} target="_blank" rel="noopener noreferrer">{t('ss.openStudio')}</a>}
                {addr && <a className="btn-ghost btn-small" href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((studio ? studio.name + ' ' : '') + addr)} target="_blank" rel="noopener noreferrer">{t('ss.openMap')}</a>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
