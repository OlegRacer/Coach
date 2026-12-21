import { useEffect, useMemo, useState } from 'react';
import TopBar from '../components/TopBar.jsx';
import Switch from '../components/Switch.jsx';
import Icon from '../components/Icon.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useUi } from '../lib/ui.jsx';
import {
  ANCHORS, ANCHOR_ORDER, DEFAULTS, applyLook, clearLook, gradient, hasSaved, normalize, readLook, saveLook,
} from '../lib/look.js';

const clone = (x) => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Готові набори: змінюють і градієнти, і акцент обох тем
const PRESETS = {
  def: () => clone(DEFAULTS),
  calm: () => {
    const s = clone(DEFAULTS);
    ['dark', 'light'].forEach((t) => {
      ['page', 'tile', 'list'].forEach((k) => { s[t][k].int = Math.round(s[t][k].int * 0.6); });
      s[t].acc.sat = Math.round(s[t].acc.sat * 0.7);
    });
    return s;
  },
  vivid: () => {
    const s = clone(DEFAULTS);
    ['dark', 'light'].forEach((t) => {
      ['page', 'tile', 'list'].forEach((k) => {
        const c = s[t][k];
        c.int = Math.min(60, Math.max(c.int, 12) * 1.6);
        c.two = true; c.hue2 = 300; c.src = 'acc';
        if (k === 'tile') c.mode = 'one';
      });
      s[t].acc.sat = 80;
    });
    return s;
  },
  ocean: () => {
    const s = clone(DEFAULTS);
    ['dark', 'light'].forEach((t) => {
      s[t].acc.hue = 205; s[t].acc.sat = 65;
      ['page', 'tile', 'list'].forEach((k) => {
        const c = s[t][k];
        c.src = 'acc'; c.two = true; c.hue2 = 160; c.int = Math.max(c.int, t === 'dark' ? 14 : 12);
        if (k === 'tile') c.mode = 'one';
      });
    });
    return s;
  },
  sunset: () => {
    const s = clone(DEFAULTS);
    ['dark', 'light'].forEach((t) => {
      s[t].acc.hue = 22; s[t].acc.sat = 78;
      ['page', 'tile', 'list'].forEach((k) => {
        const c = s[t][k];
        c.src = 'acc'; c.two = true; c.hue2 = 330; c.int = Math.max(c.int, t === 'dark' ? 14 : 12);
        if (k === 'tile') c.mode = 'one';
        if (k === 'page') c.pos = 'TR';
      });
    });
    return s;
  },
};

function Range({ label, value, min, max, unit = '%', hue, disabled, onChange }) {
  return (
    <div className={'lk-ctl' + (disabled ? ' dis' : '')}>
      <div className="lk-lbl"><span>{label}</span><output>{Math.round(value)}{unit}</output></div>
      <input type="range" className={'lk-range' + (hue ? ' lk-hue' : '')} min={min} max={max} value={Math.round(value)} disabled={disabled} onChange={(e) => onChange(+e.target.value)} />
    </div>
  );
}

function Seg({ value, options, onChange }) {
  return (
    <div className="wk-tabs lk-seg">
      {options.map(([k, label]) => <button key={k} type="button" className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{label}</button>)}
    </div>
  );
}

export default function AdminLook() {
  const { t } = useI18n();
  const { isAdmin } = useAuth();
  const { light, setTheme } = useUi();
  const th = light ? 'light' : 'dark';
  const [saved, setSaved] = useState(readLook);
  const [d, setD] = useState(() => clone(saved));
  const [main, setMain] = useState('page');
  const [csub, setCsub] = useState('cal');
  const [esub, setEsub] = useState('ex');
  const [armed, setArmed] = useState(false);
  const [msg, setMsg] = useState('');

  // чернетка діє по всьому додатку одразу; якщо вийти без збереження, повертається збережений вигляд
  useEffect(() => { applyLook(d); }, [d]);
  useEffect(() => () => applyLook(readLook()), []);
  useEffect(() => { if (!armed) return undefined; const x = setTimeout(() => setArmed(false), 3500); return () => clearTimeout(x); }, [armed]);

  const dirty = useMemo(() => !same(normalize(d), normalize(saved)), [d, saved]);
  const upd = (g, patch) => setD((p) => ({ ...p, [th]: { ...p[th], [g]: { ...p[th][g], ...patch } } }));

  if (!isAdmin) return <main className="page"><TopBar title={t('look.title')} to="/profile" /></main>;

  const grp = main === 'cards' ? csub : main === 'exg' ? esub : main;
  const C = d[th][grp];
  const A = d[th].acc;
  const sect = grp === 'tile' && C.mode === 'sect';
  const glow = ['page', 'train', 'ex'].includes(grp);
  const PG = d[th][grp === 'train' ? 'train' : 'page'];
  const posName = (k) => t('look.p.' + k);

  const save = () => { const n = normalize(d); saveLook(n); setSaved(n); setMsg(t('look.saved')); setTimeout(() => setMsg(''), 2500); };
  const cancel = () => { setD(clone(saved)); };
  const reset = () => {
    if (!armed) { setArmed(true); return; }
    clearLook(); const n = clone(DEFAULTS); setSaved(n); setD(clone(n)); setArmed(false); setMsg(t('look.wasReset')); setTimeout(() => setMsg(''), 2500);
  };

  return (
    <main className="page wide lk-page">
      <TopBar title={t('look.title')} to="/profile" />

      {/* превʼю зі справжніх компонентів: те саме бачиш і по всьому додатку */}
      <div className="lk-sticky">
      {main === 'cards' ? (
        <div className="page lk-pv lk-pvc" aria-hidden="true">
          <section className="card cw-card cw-cal"><div className="cw-head"><h3 className="cw-title">{t('cw.title')}</h3></div><div className="lk-big">2 610 <small className="muted">{t('look.pvKcal')}</small></div></section>
          <section className="card cw-card cw-water"><div className="cw-head"><h3 className="cw-title">{t('water.title')}</h3></div><div className="lk-big">885 <small className="muted">{t('look.pvMl')}</small></div></section>
          <section className="card"><b>{t('look.pvCard')}</b><span className="muted small">{t('look.pvCardH')}</span></section>
        </div>
      ) : main === 'exg' && grp === 'ex' ? (
        <div className="lk-exv" aria-hidden="true">
          {C.int > 0 && <i className="lk-exg" style={{ height: Math.min(100, C.h / 8) + '%', background: gradient(C, 'ex') }} />}
          <div className="lk-exvid"><Icon name="play" size={26} /></div>
          <section className="card lk-exc"><span className="muted small">{t('look.pvDesc')}</span></section>
        </div>
      ) : (
      <div className={'page lk-pv' + (grp === 'train' ? ' wp-play' : '')} aria-hidden="true">
        {PG.int > 0 && <i className="lk-pvglow" style={{ background: gradient({ ...PG, h: PG.h * 0.42 }, 'page') }} />}
        <div className="week">
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <span key={n} className={'day' + (n === 3 ? ' today' : '') + (n === 5 ? ' sel' : '')}>
              <span className="day-name">{t('day.short.' + n)}</span>
              <span className="day-num">{14 + n}</span>
              <span className={'dot' + (n % 2 ? ' on' : '')} />
            </span>
          ))}
        </div>
        <div className="lk-tiles">
          {[['#e8a87c', 'look.s1', 'look.s1h'], ['#8ec5ff', 'look.s2', 'look.s2h']].map(([c, ti, hi]) => (
            <span key={ti} className="tile">
              <span className="tile-icon" style={{ background: c, '--sc': c }}><Icon name="barbell" size={22} /></span>
              <span className="tile-text"><span className="tile-title">{t(ti)}</span><span className="muted small">{t(hi)}</span></span>
            </span>
          ))}
        </div>
        <span className="list-item">
          <span className="list-main"><span className="list-title">{t('look.s3')}</span><span className="muted small">{t('look.s3h')}</span></span>
          <span className="muted"><Icon name="chevron" size={20} /></span>
        </span>
        <div className="lk-btns">
          <span className="btn-primary lk-fake">{t('look.btn')}</span>
          <span className="chip active">{t('look.chip')}</span>
          <span className="chip">{t('look.chip2')}</span>
          <span className="sw on" aria-hidden="true"><i /></span>
        </div>
      </div>
      )}
      </div>

      <div className="lk-presets">
        {Object.keys(PRESETS).map((k) => <button key={k} type="button" className="chip" onClick={() => setD(normalize(PRESETS[k]()))}>{t('look.pr.' + k)}</button>)}
      </div>

      <Seg value={th} options={[['dark', t('look.dark')], ['light', t('look.light')]]} onChange={setTheme} />
      <p className="muted small lk-note">{t('look.themeNote', { th: th === 'dark' ? t('look.dark') : t('look.light') })}</p>

      <Seg value={main} options={[['page', t('look.g.page')], ['tile', t('look.g.tile')], ['list', t('look.g.list')], ['cards', t('look.g.cards')], ['exg', t('look.g.exg')], ['acc', t('look.g.acc')]]} onChange={setMain} />
      {main === 'cards' && <Seg value={csub} options={[['cal', t('look.g.cal')], ['water', t('look.g.water')], ['card', t('look.g.card')]]} onChange={setCsub} />}
      {main === 'exg' && <Seg value={esub} options={[['ex', t('look.g.exp')], ['train', t('look.g.train')]]} onChange={setEsub} />}

      {main === 'acc' ? (
        <div className="lk-box">
          <p className="muted small">{t('look.accHint')}</p>
          <Range label={t('look.hue')} value={A.hue} min={0} max={360} unit="°" hue onChange={(v) => upd('acc', { hue: v })} />
          <Range label={t('look.sat')} value={A.sat} min={0} max={100} onChange={(v) => upd('acc', { sat: v })} />
          <Range label={t('look.lig')} value={A.lig} min={30} max={85} onChange={(v) => upd('acc', { lig: v })} />
          <button type="button" className="btn-ghost lk-sm" onClick={() => upd('acc', clone(DEFAULTS[th].acc))}>{t('look.resetAcc')}</button>
        </div>
      ) : (
        <div className="lk-box">
          {['page', 'cal', 'water', 'card', 'ex', 'train'].includes(grp) && <p className="muted small">{t('look.h.' + grp)}</p>}
          {grp === 'tile' && (
            <>
              <div className="lk-lbl"><span>{t('look.tileMode')}</span></div>
              <Seg value={C.mode} options={[['sect', t('look.tileSect')], ['one', t('look.tileOne')]]} onChange={(v) => upd('tile', { mode: v })} />
              {sect && <p className="muted small">{t('look.tileSectHint')}</p>}
            </>
          )}
          {!sect && (
            <>
              <Switch on={C.src === 'acc'} onChange={(v) => upd(grp, { src: v ? 'acc' : 'custom' })}>{t('look.byAcc')}</Switch>
              {C.src === 'custom' && (
                <>
                  <Range label={t('look.hue')} value={C.hue} min={0} max={360} unit="°" hue onChange={(v) => upd(grp, { hue: v })} />
                  <Range label={t('look.sat')} value={C.sat} min={0} max={100} onChange={(v) => upd(grp, { sat: v })} />
                  <Range label={t('look.lig')} value={C.lig} min={0} max={90} onChange={(v) => upd(grp, { lig: v })} />
                </>
              )}
            </>
          )}
          <Range label={t('look.int')} value={C.int} min={0} max={70} onChange={(v) => upd(grp, { int: v })} />
          <Switch on={C.two} onChange={(v) => upd(grp, { two: v })}>{t('look.two')}</Switch>
          {C.two && <Range label={t('look.hue2')} value={C.hue2} min={0} max={360} unit="°" hue onChange={(v) => upd(grp, { hue2: v })} />}

          <div className="lk-lbl"><span>{t('look.shape')}</span></div>
          <Seg value={C.shape} options={[['radial', t('look.radial')], ['linear', t('look.linear')]]} onChange={(v) => upd(grp, { shape: v })} />
          {C.shape === 'linear' ? (
            <Range label={t('look.ang')} value={C.ang} min={0} max={360} unit="°" onChange={(v) => upd(grp, { ang: v })} />
          ) : (
            <>
              <div className="lk-lbl"><span>{t('look.from')}</span><output>{C.pos === 'C' ? t('look.fromCenter') : t('look.fromEdge')} · {posName(C.pos)}</output></div>
              <div className="lk-anch">
                {ANCHOR_ORDER.map((k) => {
                  const ok = true;
                  return <button key={k} type="button" disabled={!ok} aria-label={posName(k)} className={C.pos === k ? 'on' : ''} onClick={() => upd(grp, { pos: k })} style={{ gridColumn: ANCHORS[k][0] / 50 + 1, gridRow: ANCHORS[k][1] / 50 + 1 }} />;
                })}
              </div>
            </>
          )}
          <Range label={t('look.reach')} value={C.reach} min={20} max={160} onChange={(v) => upd(grp, { reach: v })} />
          {glow && (grp === 'ex' || C.shape === 'radial') && <Range label={t('look.height')} value={C.h} min={200} max={800} unit=" px" onChange={(v) => upd(grp, { h: v })} />}
          <button type="button" className="btn-ghost lk-sm" onClick={() => upd(grp, clone(DEFAULTS[th][grp]))}>{t('look.resetGrp')}</button>
        </div>
      )}

      <div className="lk-foot">
        <button type="button" className="btn-primary" disabled={!dirty} onClick={save}>{t('look.save')}</button>
        <button type="button" className="btn-ghost" disabled={!dirty} onClick={cancel}>{t('look.cancel')}</button>
        <button type="button" className={armed ? 'btn-danger armed' : 'btn-danger'} disabled={!hasSaved() && !dirty && same(normalize(d), DEFAULTS)} onClick={reset}>{armed ? t('look.resetSure') : t('look.reset')}</button>
        {msg && <p className="muted small" role="status">{msg}</p>}
        <p className="muted small">{t('look.foot')}</p>
      </div>
    </main>
  );
}
