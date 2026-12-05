import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import BodyCamera from '../components/BodyCamera.jsx';
import FeatureLock from '../components/FeatureLock.jsx';
import { useFeature } from '../lib/features.js';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { bodyOf } from '../lib/calories.js';
import { addMeasure, weightFor } from '../lib/body.js';
import { bodyAiLeft, estimateBody } from '../lib/bodyAi.js';
import { dayStr } from '../lib/diary.js';

const ZONES = ['waist', 'hip', 'chest', 'shoulders', 'arm', 'thigh', 'calf'];

// Оцінка за фото: два кадри в контурі (спереду, збоку) -> згода -> результат -> зберегти як замір.
export default function BodyEstimate() {
  const { t } = useI18n();
  const { user, details } = useAuth();
  const nav = useNavigate();
  const b = bodyOf(details);
  const aiOk = useFeature('ai_body');
  const [cam, setCam] = useState('');
  const [shots, setShots] = useState({});
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [err, setErr] = useState('');
  const [res, setRes] = useState(null);
  const ready = shots.front && shots.side;

  const run = async () => {
    setBusy(true); setErr(''); setWait(0);
    const r = await estimateBody({ front: shots.front.b64, side: shots.side.b64, height: b.height, gender: b.gender, weight: weightFor(b.weight), onWait: setWait });
    setBusy(false); setWait(0);
    if (r && r.ok) setRes(r);
    else { const key = 'body.ai.e.' + ((r && r.error) || 'failed'); const m = t(key); setErr(m !== key ? m : t('body.ai.e.failed')); }
  };
  const save = () => {
    const vals = {};
    ZONES.forEach((k) => { if (res[k] > 0) vals[k] = res[k]; });
    addMeasure(user, vals, dayStr(), { bf: res.bf });
    nav('/body');
  };
  if (!aiOk) return <main className="page wide bd-page"><TopBar title={t('body.ai.title')} /><FeatureLock id="ai_body" /></main>;
  if (!b.gender || !b.height) {
    return <main className="page wide bd-page"><TopBar title={t('body.ai.title')} /><p className="err" role="alert">{t('body.needProfile')}</p></main>;
  }
  return (
    <main className="page wide bd-page">
      <TopBar title={t('body.ai.title')} />
      {!res && (
        <>
          <section className="card stack">
            <h2 className="h2">{t('body.ai.how')}</h2>
            <ul className="bd-list">
              <li>{t('body.ai.t1')}</li><li>{t('body.ai.t2')}</li><li>{t('body.ai.t3')}</li><li>{t('body.ai.t4')}</li>
            </ul>
            <span className="muted small">{t('body.ai.acc')}</span>
          </section>
          <div className="bd-shots">
            {['front', 'side'].map((k) => (
              <button key={k} type="button" className="bd-shot" onClick={() => setCam(k)} aria-label={t('body.a.' + k)}>
                {shots[k] ? <img src={shots[k].url} alt={t('body.a.' + k)} /> : <span className="muted">+</span>}
                <small>{t('body.a.' + k)}</small>
              </button>
            ))}
          </div>
          {ready && (
            <section className="card stack">
              <b>{t('body.ai.consentTitle')}</b>
              <ul className="bd-list">
                <li>{t('body.ai.c1')}</li><li>{t('body.ai.c2')}</li><li>{t('body.ai.c3')}</li>
              </ul>
              <label className="row between">
                <span>{t('body.ai.agree')}</span>
                <button type="button" className={'sw' + (agree ? ' on' : '')} role="switch" aria-checked={agree} aria-label={t('body.ai.agree')} onClick={() => setAgree(!agree)}><i /></button>
              </label>
            </section>
          )}
          {err && <p className="err" role="alert">{err}</p>}
          {wait > 0 && <p className="muted small">{t('body.ai.busy', { n: wait })}</p>}
          <button type="button" className="btn-primary" disabled={!ready || !agree || busy} onClick={run}>{busy ? t('body.ai.working') : t('body.ai.go')}</button>
          <span className="muted small">{t('body.ai.left', { n: bodyAiLeft() })}</span>
        </>
      )}
      {res && (
        <>
          <section className="card stack bd-hero">
            <span className="muted small">{t('body.ai.bf')} <span className="bd-tag">{t('body.ai.tag')}</span></span>
            <div className="bd-big">{String(res.bf).replace('.', ',')}<small> %</small></div>
            {res.quality === 'poor' && <p className="tw-warn">{t('body.ai.poor')}</p>}
          </section>
          <section className="card stack">
            {ZONES.map((k) => <div className="row between" key={k}><span>{t('body.f.' + k)}</span><b>{res[k] > 0 ? String(res[k]).replace('.', ',') + ' ' + t('body.cm') : '—'}</b></div>)}
            <span className="muted small">{t('body.ai.noNeck')}</span>
          </section>
          <button type="button" className="btn-primary" onClick={save}>{t('body.ai.save')}</button>
          <button type="button" className="btn-ghost" onClick={() => { setRes(null); setShots({}); setAgree(false); }}>{t('body.ai.discard')}</button>
        </>
      )}
      <BodyCamera open={!!cam} angle={cam || 'front'} onClose={() => setCam('')} onShot={(s) => { setShots((x) => ({ ...x, [cam]: s })); setCam(''); }} />
    </main>
  );
}
