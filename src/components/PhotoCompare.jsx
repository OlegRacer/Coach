import { useEffect, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { ANGLES } from '../lib/body.js';

// Фото до / після: вибір ракурсу, дві дати поруч. onDelete — лише для учня.
export default function PhotoCompare({ photos, onDelete, angle: ang, onAngle }) {
  const { t, locale } = useI18n();
  const [own, setOwn] = useState('front');
  const angle = ang || own;
  const setAngle = onAngle || setOwn;
  const list = photos.filter((p) => p.angle === angle);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  useEffect(() => {
    setA(list.length ? list[0].id : '');
    setB(list.length > 1 ? list[list.length - 1].id : '');
  }, [angle, photos]); // eslint-disable-line react-hooks/exhaustive-deps
  const date = (d) => new Date(d + 'T12:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const pick = (val, set, label) => {
    const p = list.find((x) => x.id === val);
    return (
      <div className="bd-pic">
        <div className="bd-pic-img">{p && p.url ? <img src={p.url} alt={label} loading="lazy" /> : <span className="muted small">{t('body.noPhoto')}</span>}</div>
        <select value={val} onChange={(e) => set(e.target.value)} aria-label={label}>
          <option value="">—</option>
          {list.map((x) => <option key={x.id} value={x.id}>{date(x.day)}</option>)}
        </select>
        {onDelete && p && <button type="button" className="btn-ghost btn-small" onClick={() => onDelete(p)}>{t('sa.delete')}</button>}
      </div>
    );
  };
  return (
    <section className="card stack">
      <div className="wk-tabs" role="tablist">
        {ANGLES.map((k) => <button key={k} type="button" role="tab" aria-selected={angle === k} className={angle === k ? 'on' : ''} onClick={() => setAngle(k)}>{t('body.a.' + k)}</button>)}
      </div>
      {list.length === 0 ? <p className="muted small">{t('body.noPhotos')}</p> : (
        <div className="bd-pics">{pick(a, setA, t('body.before'))}{pick(b, setB, t('body.after'))}</div>
      )}
    </section>
  );
}
