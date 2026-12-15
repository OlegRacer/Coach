import { useState } from 'react';
import PlanPicker from '../admin/PlanPicker.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL } from '../lib/content.jsx';
import { lastSetOf } from '../lib/workouts.js';
import { normItem } from '../lib/workoutPlan.js';
import Switch from './Switch.jsx';
import TempoFields from './TempoFields.jsx';

const num = (v) => String(v).replace(/[^0-9.,]/g, '');

// Редактор тренування: той самий для тренера й учня. value = { items }, onChange(newValue).
export default function WorkoutEditor({ value, onChange }) {
  const { t } = useI18n();
  const L = useL();
  const { isAdmin } = useAuth();
  const { sectionOpen, openCount } = useContent();
  const items = value.items || [];
  const [pick, setPick] = useState(false);
  const [own, setOwn] = useState('');
  const set = (next) => onChange({ ...value, items: next });
  const patch = (i, p) => set(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const a = items.slice();
    [a[i], a[j]] = [a[j], a[i]];
    set(a);
  };
  const add = (it) => set([...items, normItem(it)]);
  const addEx = (e) => {
    const name = L(e.title) || e.id;
    const last = lastSetOf(name, e.id);
    add({ id: e.id, n: name, kg: last && last.kg ? last.kg : 0, reps: last && last.r ? last.r : 10 });
  };
  return (
    <div className="wp-ed">
      {items.length === 0 && <p className="muted">{t('wp.empty')}</p>}
      {items.map((x, i) => (
        <div key={x.k} className={'wp-item' + (x.link ? ' linked' : '') + (i > 0 && items[i - 1].link ? ' chained' : '')}>
          <div className="wp-item-head">
            <b className="wp-item-name">{x.n}</b>
            <button type="button" className="wp-sq" aria-label={t('wp.up')} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button type="button" className="wp-sq" aria-label={t('wp.down')} disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button type="button" className="wp-sq" aria-label={t('sa.delete')} onClick={() => set(items.filter((_, j) => j !== i))}>×</button>
          </div>
          <div className="wp-seg">
            <button type="button" className={x.mode === 'reps' ? 'on' : ''} aria-pressed={x.mode === 'reps'} onClick={() => patch(i, { mode: 'reps' })}>{t('wp.modeReps')}</button>
            <button type="button" className={x.mode === 'time' ? 'on' : ''} aria-pressed={x.mode === 'time'} onClick={() => patch(i, { mode: 'time' })}>{t('wp.modeTime')}</button>
          </div>
          <div className="wp-grid">
            <label><span>{t('wp.sets')}</span><input inputMode="numeric" value={x.sets} onChange={(e) => patch(i, { sets: num(e.target.value) })} /></label>
            {x.mode === 'reps' ? (
              <>
                <label><span>{t('wp.reps')}</span><input inputMode="numeric" value={x.reps} onChange={(e) => patch(i, { reps: num(e.target.value) })} /></label>
                <label><span>{t('wp.kg')}</span><input inputMode="decimal" value={x.kg} onChange={(e) => patch(i, { kg: num(e.target.value) })} /></label>
              </>
            ) : (
              <label><span>{t('wp.sec')}</span><input inputMode="numeric" value={x.sec} onChange={(e) => patch(i, { sec: num(e.target.value) })} /></label>
            )}
            <label><span>{t('wp.rest')}</span><input inputMode="numeric" value={x.rest} onChange={(e) => patch(i, { rest: num(e.target.value) })} /></label>
          </div>
          {!x.link && !(i > 0 && items[i - 1].link) && <TempoFields value={x} sets={x.sets} mode={x.mode} reps={x.reps} sec={x.sec} onChange={(p) => patch(i, p)} />}
          <input className="wp-note" maxLength={200} placeholder={t('wp.note')} value={x.note} onChange={(e) => patch(i, { note: e.target.value })} />
          {i < items.length - 1 && (
            <Switch on={!!x.link} onChange={() => patch(i, { link: !x.link })}>{t('wp.superset')}</Switch>
          )}
        </div>
      ))}

      <button type="button" className="btn-ghost wp-addbtn" aria-expanded={pick} onClick={() => setPick(!pick)}>{pick ? t('wp.hidePick') : '+ ' + t('wp.addEx')}</button>
      {pick && (
        <div className="wp-pick">
          <PlanPicker hideEmpty onPick={addEx} canSection={(x) => isAdmin || sectionOpen(x.id) || openCount(x.id) > 0} canExercise={(e) => isAdmin || !e.locked} />
        </div>
      )}
      <div className="row wp-own">
        <input className="fd-name" placeholder={t('wp.ownPh')} maxLength={80} value={own} onChange={(e) => setOwn(e.target.value)} />
        <button type="button" className="btn-ghost" disabled={!own.trim()} onClick={() => { add({ n: own.trim() }); setOwn(''); }}>{t('wp.ownAdd')}</button>
      </div>
      <p className="muted small">{t('wp.ownHint')}</p>
    </div>
  );
}
