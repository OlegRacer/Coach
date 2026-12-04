import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import useScrollLock from '../lib/useScrollLock.js';
import useSheetDrag from '../lib/useSheetDrag.js';
import { dayStr } from '../lib/diary.js';
import { EXTRA, FIELDS, MAIN, addMeasure, bodyFat, lastMeasure } from '../lib/body.js';

const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };

// «Новий замір»: шия, талія, стегна (для формули) і додаткові обхвати. % жиру рахується одразу.
export default function BodySheet({ open, onClose, gender, height }) {
  const { t } = useI18n();
  const { user } = useAuth();
  useScrollLock(open);
  const [sheetRef, drag] = useSheetDrag(open, onClose);
  const [v, setV] = useState({});
  const [err, setErr] = useState('');
  useEffect(() => { if (open) { setV({}); setErr(''); } }, [open]);
  const last = lastMeasure();
  const vals = {};
  FIELDS.forEach((k) => { const n = num(v[k]); if (n) vals[k] = n; });
  const bf = bodyFat(vals, gender, height);
  const save = () => {
    const bad = FIELDS.find((k) => vals[k] && (vals[k] < 10 || vals[k] > 250));
    if (bad) return setErr(t('body.badRange'));
    if (!vals.neck || !vals.waist || (gender === 'female' && !vals.hip)) return setErr(t('body.needMain'));
    if (gender !== 'female' && vals.waist <= vals.neck) return setErr(t('body.waistNeck'));
    addMeasure(user, vals, dayStr());
    onClose();
  };
  return createPortal(
    <div className={'sheet-root' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={t('body.new')} style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}>
        <div className="sheet-head"><span className="sheet-grab" aria-hidden="true" /></div>
        <div className="sheet-body macro-food">
          <h2 className="h2">{t('body.new')}</h2>
          {MAIN.map((k) => (
            <label key={k} className="bd-inp">
              <span>{t('body.f.' + k)}<small className="muted"> {t('body.h.' + k)}</small></span>
              <input type="text" inputMode="decimal" placeholder={last && last.v[k] ? String(last.v[k]) : ''} value={v[k] || ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} aria-label={t('body.f.' + k)} />
              <i>{t('body.cm')}</i>
            </label>
          ))}
          <p className="muted small">{t('body.extra')}</p>
          {EXTRA.map((k) => (
            <label key={k} className="bd-inp">
              <span>{t('body.f.' + k)}</span>
              <input type="text" inputMode="decimal" placeholder={last && last.v[k] ? String(last.v[k]) : ''} value={v[k] || ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} aria-label={t('body.f.' + k)} />
              <i>{t('body.cm')}</i>
            </label>
          ))}
          <div className="card"><span className="muted small">{t('body.bfLabel')}</span><br /><b className="bd-est">{bf != null ? String(bf).replace('.', ',') + ' %' : '—'}</b></div>
          {err && <p className="err" role="alert">{err}</p>}
          <button type="button" className="btn-primary" onClick={save}>{t('body.save')}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
