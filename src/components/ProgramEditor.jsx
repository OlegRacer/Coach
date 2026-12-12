import { useState } from 'react';
import WorkoutEditor from './WorkoutEditor.jsx';
import { useI18n } from '../i18n/index.jsx';
import { newKey } from '../lib/workoutPlan.js';

const DOW = [1, 2, 3, 4, 5, 6, 0]; // пн … нд

// Редактор програми: режим, дні тижня, набір тренувань і тижні. value = { mode, dows, workouts, weeks }.
export default function ProgramEditor({ value, onChange }) {
  const { t } = useI18n();
  const [open, setOpen] = useState('');
  const set = (p) => onChange({ ...value, ...p });
  const addW = () => { const id = newKey(); set({ workouts: [...value.workouts, { id, title: '', items: [] }] }); setOpen(id); };
  const patchW = (id, p) => set({ workouts: value.workouts.map((w) => (w.id === id ? { ...w, ...p } : w)) });
  const delW = (id) => set({ workouts: value.workouts.filter((w) => w.id !== id), weeks: value.weeks.map((wk) => wk.filter((x) => x !== id)) });
  const patchWeek = (wi, fn) => set({ weeks: value.weeks.map((wk, i) => (i === wi ? fn(wk) : wk)) });
  const tn = (w, i) => w.title || t('wp.workoutN', { n: i + 1 });
  return (
    <div className="wp-ed">
      <div className="wp-item">
        <b>{t('wp.howToGo')}</b>
        <div className="wp-seg">
          <button type="button" className={value.mode === 'cal' ? 'on' : ''} onClick={() => set({ mode: 'cal' })}>{t('wp.byCalendar')}</button>
          <button type="button" className={value.mode === 'free' ? 'on' : ''} onClick={() => set({ mode: 'free' })}>{t('wp.free')}</button>
        </div>
        {value.mode === 'cal' ? (
          <>
            <span className="muted small">{t('wp.dows')}</span>
            <div className="wp-dows">
              {DOW.map((d) => (
                <button key={d} type="button" className={value.dows.includes(d) ? 'on' : ''} aria-pressed={value.dows.includes(d)} onClick={() => set({ dows: value.dows.includes(d) ? value.dows.filter((x) => x !== d) : [...value.dows, d].sort() })}>{t('wp.dow' + d)}</button>
              ))}
            </div>
            <p className="muted small">{t('wp.calHintEd')}</p>
          </>
        ) : <p className="muted small">{t('wp.freeHintEd')}</p>}
      </div>

      <h3 className="h2">{t('wp.workoutsOf')}</h3>
      {value.workouts.map((w, i) => (
        <div key={w.id} className="wp-item">
          <div className="wp-item-head">
            <input className="field wp-item-name" maxLength={80} placeholder={t('wp.workoutN', { n: i + 1 })} value={w.title} onChange={(e) => patchW(w.id, { title: e.target.value })} />
            <button type="button" className="wp-sq" aria-expanded={open === w.id} onClick={() => setOpen(open === w.id ? '' : w.id)}>{open === w.id ? '▴' : '▾'}</button>
            <button type="button" className="wp-sq" aria-label={t('sa.delete')} onClick={() => delW(w.id)}>×</button>
          </div>
          <span className="muted small">{t('wp.exCount', { n: w.items.length })}</span>
          {open === w.id && <WorkoutEditor value={w} onChange={(nw) => patchW(w.id, { items: nw.items })} />}
        </div>
      ))}
      <button type="button" className="btn-ghost" onClick={addW}>+ {t('wp.addWorkout')}</button>

      <h3 className="h2">{t('wp.weeks')}</h3>
      {value.weeks.map((wk, wi) => (
        <div key={wi} className="wp-item">
          <div className="wp-item-head">
            <b className="wp-item-name">{t('wp.week', { n: wi + 1 })}</b>
            <button type="button" className="wp-sq" aria-label={t('wp.copyTo')} disabled={wi === value.weeks.length - 1} title={t('wp.copyTo')} onClick={() => set({ weeks: value.weeks.map((x, i) => (i > wi ? wk.slice() : x)) })}>⧉</button>
            <button type="button" className="wp-sq" aria-label={t('sa.delete')} onClick={() => set({ weeks: value.weeks.filter((_, i) => i !== wi) })}>×</button>
          </div>
          {wk.map((wid, n) => {
            const wi2 = value.workouts.findIndex((x) => x.id === wid);
            const w = value.workouts[wi2];
            return (
              <div key={n} className="wp-wrow">
                <span className="wp-day-n">{n + 1}</span>
                <b className="wp-item-name">{w ? tn(w, wi2) : '—'}</b>
                <button type="button" className="wp-sq" disabled={n === 0} onClick={() => patchWeek(wi, (a) => { const b = a.slice(); [b[n - 1], b[n]] = [b[n], b[n - 1]]; return b; })}>↑</button>
                <button type="button" className="wp-sq" disabled={n === wk.length - 1} onClick={() => patchWeek(wi, (a) => { const b = a.slice(); [b[n + 1], b[n]] = [b[n], b[n + 1]]; return b; })}>↓</button>
                <button type="button" className="wp-sq" onClick={() => patchWeek(wi, (a) => a.filter((_, j) => j !== n))}>×</button>
              </div>
            );
          })}
          {value.workouts.length > 0 && (
            <div className="chips">
              {value.workouts.map((w, i) => <button key={w.id} type="button" className="chip" onClick={() => patchWeek(wi, (a) => [...a, w.id])}>+ {tn(w, i)}</button>)}
            </div>
          )}
        </div>
      ))}
      <button type="button" className="btn-ghost" onClick={() => set({ weeks: [...value.weeks, []] })}>+ {t('wp.addWeek')}</button>
    </div>
  );
}
