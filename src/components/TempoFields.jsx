import { useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { TEMPO_KEYS, tempoLen, normPhases } from '../lib/workoutPlan.js';
import Switch from './Switch.jsx';

const PRESETS = [
  { id: 'p1', ph: [{ k: 'd', s: 2 }, { k: 'u', s: 2 }] },
  { id: 'p2', ph: [{ k: 'd', s: 3 }, { k: 'p', s: 1 }, { k: 'u', s: 1 }] },
  { id: 'p3', ph: [{ k: 'i', s: 3 }, { k: 'e', s: 3 }] }
];

// Спільний редактор «Контроль темпу» і «Сторони» для вправи.
// value = { tp, tps, sd }, onChange(patch) — патч для вправи (undefined = прибрати поле).
export default function TempoFields({ value, sets, mode, reps, sec, canSides = true, onChange }) {
  const { t } = useI18n();
  const n = Math.max(1, Math.min(12, Number(sets) || 1));
  const on = !!((value.tp && value.tp.length) || (value.tps && value.tps.some((a) => a && a.length)));
  const [per, setPer] = useState(!!(value.tps && value.tps.length));
  const [cur, setCur] = useState(0);
  const base = value.tp && value.tp.length ? value.tp : PRESETS[0].ph;
  const idx = Math.min(cur, n - 1);
  const phases = per ? ((value.tps && value.tps[idx] && value.tps[idx].length ? value.tps[idx] : base)) : base;

  const setPhases = (ph) => {
    const clean = normPhases(ph);
    if (!per) { onChange({ tp: clean.length ? clean : undefined, tps: undefined }); return; }
    const arr = Array.from({ length: n }, (_, i) => (i === idx ? clean : (value.tps && value.tps[i] && value.tps[i].length ? value.tps[i] : base)));
    onChange({ tp: base, tps: arr });
  };
  const turn = (v) => {
    if (!v) { onChange({ tp: undefined, tps: undefined }); setPer(false); return; }
    onChange({ tp: PRESETS[0].ph, tps: undefined });
  };
  const choosePer = (v) => {
    setPer(v);
    setCur(0);
    if (v) onChange({ tp: base, tps: Array.from({ length: n }, () => base) });
    else onChange({ tp: base, tps: undefined });
  };
  const upd = (i, p) => setPhases(phases.map((f, j) => (j === i ? { ...f, ...p } : f)));
  const cycle = (i) => upd(i, { k: TEMPO_KEYS[(TEMPO_KEYS.indexOf(phases[i].k) + 1) % TEMPO_KEYS.length] });
  const len = tempoLen(phases);
  const count = mode === 'time' ? Math.max(1, Math.floor((Number(sec) || 0) / Math.max(1, len))) : Math.max(1, parseInt(reps, 10) || 1);

  return (
    <div className="tmp">
      <Switch on={on} onChange={turn}><b>{t('tmp.title')}</b><small>{t('tmp.hint')}</small></Switch>
      {on && (
        <div className="tmp-body">
          <div className="wp-seg">
            <button type="button" className={!per ? 'on' : ''} aria-pressed={!per} onClick={() => choosePer(false)}>{t('tmp.all')}</button>
            <button type="button" className={per ? 'on' : ''} aria-pressed={per} onClick={() => choosePer(true)}>{t('tmp.per')}</button>
          </div>
          {per && (
            <div className="tmp-tabs">
              {Array.from({ length: n }, (_, i) => (
                <button key={i} type="button" className={i === idx ? 'on' : ''} aria-pressed={i === idx} onClick={() => setCur(i)}>{i + 1}</button>
              ))}
            </div>
          )}
          <div className="chips tmp-presets">
            {PRESETS.map((p) => <button key={p.id} type="button" className="chip" onClick={() => setPhases(p.ph)}>{t('tmp.' + p.id)}</button>)}
          </div>
          {phases.map((f, i) => (
            <div key={i} className="tmp-row">
              <button type="button" className="tmp-name" onClick={() => cycle(i)} aria-label={t('tmp.' + f.k)}>{t('tmp.' + f.k)}</button>
              <button type="button" className="wp-sq" aria-label="−" disabled={f.s <= 1} onClick={() => upd(i, { s: f.s - 1 })}>−</button>
              <b className="tmp-s">{f.s} {t('tmp.sec')}</b>
              <button type="button" className="wp-sq" aria-label="+" disabled={f.s >= 30} onClick={() => upd(i, { s: f.s + 1 })}>+</button>
              <button type="button" className="wp-sq" aria-label={t('sa.delete')} disabled={phases.length <= 1} onClick={() => setPhases(phases.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          {phases.length < 6 && <button type="button" className="btn-ghost tmp-add" onClick={() => setPhases([...phases, { k: 'd', s: 2 }])}>+ {t('tmp.addPhase')}</button>}
          <p className="muted small tmp-sum">{mode === 'time' ? t('tmp.sumTime', { a: len, b: count, c: sec || 0 }) : t('tmp.sumReps', { a: len, b: count, c: len * count })}</p>
        </div>
      )}
      {canSides && (
        <>
          <Switch on={!!value.sd} onChange={(v) => onChange({ sd: v ? true : undefined })}><b>{t('sd.title')}</b><small>{t('sd.hint')}</small></Switch>
          {value.sd && <p className="muted small tmp-sum">{t('sd.sum', { a: n, b: n * 2 })}</p>}
        </>
      )}
    </div>
  );
}
