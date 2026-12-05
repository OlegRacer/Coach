import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import BodySheet from '../components/BodySheet.jsx';
import BodyStats from '../components/BodyStats.jsx';
import FeatureLock from '../components/FeatureLock.jsx';
import { useAuth } from '../auth/index.jsx';
import { useFeature } from '../lib/features.js';
import { useI18n } from '../i18n/index.jsx';
import { bodyOf } from '../lib/calories.js';
import { weights } from '../lib/diary.js';
import { daysSinceMeasure, measures, localToServer, pullBody, pullSee, serverToLocal, readRem, readSee, removeMeasure, useBody, weightFor, writeRem, writeSee } from '../lib/body.js';

// Заміри тіла (учень): оцінка % жиру, обхвати, історія, фото, дозвіл тренеру.
export default function Body() {
  const { t, locale } = useI18n();
  const { user, details } = useAuth();
  useBody();
  const aiOk = useFeature('ai_body');
  const [open, setOpen] = useState(false);
  const [see, setSee] = useState(readSee);
  const [rem, setRem] = useState(readRem);
  const [armed, setArmed] = useState('');
  const b = bodyOf(details);
  useEffect(() => { pullBody(user); pullSee(user).then(() => setSee(readSee())); }, [user]);
  const list = measures();
  const ws = weights();
  const weightAt = (day) => {
    if (!ws.length) return weightFor(b.weight);
    let best = ws[0];
    ws.forEach((w) => { if (Math.abs(new Date(w.day) - new Date(day)) < Math.abs(new Date(best.day) - new Date(day))) best = w; });
    return best.kg;
  };
  const toggleSee = async () => {
    const v = !see;
    setSee(v);
    await writeSee(user, v);
    if (v) localToServer(user); else serverToLocal(user);
  };
  const toggleRem = () => { const v = !rem; setRem(v); writeRem(v); };
  const del = (day) => {
    if (armed === day) { setArmed(''); removeMeasure(user, day); } else { setArmed(day); setTimeout(() => setArmed((a) => (a === day ? '' : a)), 3000); }
  };
  const due = rem && list.length > 0 && daysSinceMeasure() >= 14;
  return (
    <main className="page wide bd-page">
      <TopBar title={t('body.title')} />
      {(!b.gender || !b.height) && <p className="err" role="alert">{t('body.needProfile')}</p>}
      {due && <p className="tw-warn">{t('body.due')}</p>}
      <BodyStats list={list} gender={b.gender} height={b.height} weightAt={weightAt} />
      <button type="button" className="btn-primary" onClick={() => setOpen(true)}>{t('body.new')}</button>
      {aiOk ? <Link to="/body/estimate" className="btn-ghost bd-link">{t('body.ai.title')}</Link> : <FeatureLock id="ai_body" />}
      <Link to="/body/photos" className="btn-ghost bd-link">{t('body.photos')}</Link>
      {list.length > 0 && (
        <section className="card stack">
          <h2 className="h2">{t('body.history')}</h2>
          {list.slice().reverse().map((m) => (
            <div className="row between" key={m.day}>
              <span>{new Date(m.day + 'T12:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })}{m.v.ai ? <span className="bd-tag">{t('body.ai.tag')}</span> : null}</span>
              <span className="muted small">{t('body.f.waist')} {m.v.waist || '—'}</span>
              <button type="button" className={'btn-ghost danger btn-small bd-del' + (armed === m.day ? ' armed' : '')} onClick={() => del(m.day)}>{armed === m.day ? t('sa.deleteConfirm') : t('sa.delete')}</button>
            </div>
          ))}
        </section>
      )}
      <section className="card stack">
        <div className="row between">
          <span><b>{t('body.see')}</b><br /><span className="muted small">{t('body.seeHint')}</span></span>
          <button type="button" className={'sw' + (see ? ' on' : '')} role="switch" aria-checked={see} aria-label={t('body.see')} onClick={toggleSee}><i /></button>
        </div>
        <div className="row between">
          <span><b>{t('body.rem')}</b><br /><span className="muted small">{t('body.remHint')}</span></span>
          <button type="button" className={'sw' + (rem ? ' on' : '')} role="switch" aria-checked={rem} aria-label={t('body.rem')} onClick={toggleRem}><i /></button>
        </div>
      </section>
      <BodySheet open={open} onClose={() => setOpen(false)} gender={b.gender} height={b.height} />
    </main>
  );
}
