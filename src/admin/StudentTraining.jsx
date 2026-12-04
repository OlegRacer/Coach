import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useI18n } from '../i18n/index.jsx';
import { useAuth } from '../auth/index.jsx';
import { DEFAULT_LEVELS, DEFAULT_SETTINGS, entryText, lastDays, lvName, totals, warnings } from '../lib/workouts.js';
import { dayStr } from '../lib/diary.js';

// Тренер: тренування учня — рівень (можна змінити), підсумок за 7 днів, записи (змінити чи видалити).
export default function StudentTraining({ studentId, coaching }) {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const [logs, setLogs] = useState({});
  const [levels, setLevels] = useState(DEFAULT_LEVELS);
  const [st, setSt] = useState(DEFAULT_SETTINGS);
  const [prof, setProf] = useState(null);
  const [err, setErr] = useState('');
  const [editId, setEditId] = useState('');
  const [val, setVal] = useState('');
  const [armed, setArmed] = useState('');
  const load = useCallback(async () => {
    const from = lastDays(28)[0];
    const [a, b, c, d] = await Promise.all([
      supabase.from('workout_log').select('day,train').eq('user_id', studentId).gte('day', from),
      supabase.from('training_levels').select('*').order('position').order('created_at'),
      supabase.from('training_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('training_profile').select('*').eq('user_id', studentId).maybeSingle()
    ]);
    if (a.error) setErr(a.error.message + ' — ' + t('wk.runSql'));
    const m = {};
    (a.data || []).forEach((r) => { m[r.day] = Array.isArray(r.train) ? r.train : []; });
    setLogs(m);
    if (b.data && b.data.length) setLevels(b.data);
    if (c.data) setSt({ ...DEFAULT_SETTINGS, ...c.data });
    setProf(d.data || null);
  }, [studentId, t]);
  useEffect(() => { load(); }, [load]);

  const level = levels.find((l) => prof && l.id === prof.level_id) || levels[0];
  const idx = levels.findIndex((l) => l.id === level.id);
  const today = dayStr();
  const tot = totals(logs, today);
  const w = warnings(tot, level, st, coaching);
  const up = level.min_sets + 0.7 * (level.max_sets - level.min_sets);
  const suggest = idx < levels.length - 1 && [0, 7, 14, 21].every((back) => {
    const end = lastDays(back + 1, today)[0];
    return totals(logs, end).sets >= up;
  });
  const setLevel = async (id) => {
    const { error } = await supabase.from('training_profile').upsert({ user_id: studentId, level_id: id, set_by: 'coach', updated_at: new Date().toISOString() });
    setErr(error ? error.message : '');
    load();
  };
  const saveDay = async (day, list) => {
    const { error } = await supabase.from('workout_log').upsert({ user_id: studentId, day, train: list, updated_at: new Date().toISOString() });
    setErr(error ? error.message : '');
    setEditId('');
    load();
  };
  const del = (day, id) => {
    if (armed === id) { setArmed(''); saveDay(day, logs[day].filter((e) => e.id !== id)); } else { setArmed(id); setTimeout(() => setArmed((a) => (a === id ? '' : a)), 3000); }
  };
  // що можна змінити в записі: кількість підходів класу, хвилини, кроки або втома
  const field = (e) => (e.kind === 's' && e.n != null ? ['n', e.n] : e.kind === 'a' ? ['min', e.min] : e.kind === 'k' ? ['n', e.n] : e.kind === 's' ? ['rpe', e.rpe || ''] : null);
  const saveEdit = (day, e) => {
    const [k] = field(e);
    const n = Math.max(0, Math.round(Number(val) || 0));
    saveDay(day, logs[day].map((x) => (x.id === e.id ? { ...x, [k]: n || (k === 'rpe' ? undefined : 0) } : x)));
  };
  const days = lastDays(28).reverse().filter((d) => (logs[d] || []).length);
  return (
    <div className="stack">
      {err && <p className="err" role="alert">{err}</p>}
      <section className="card stack">
        <div className="row between"><b>{t('trs.level')}</b><span className="chip active">{level.emoji} {lvName(level, locale)}</span></div>
        <p className="muted small">{prof ? (prof.set_by === 'coach' ? t('wk.byCoach') : t('trs.byStudent')) : t('trs.notChosen')}</p>
        <div className="chips">
          {levels.map((l) => <button key={l.id} type="button" className={'chip' + (l.id === level.id ? ' active' : '')} onClick={() => setLevel(l.id)}>{l.emoji} {lvName(l, locale)}</button>)}
        </div>
        {suggest && <p className="tw-warn">{t('trs.suggest', { lv: lvName(levels[idx + 1], locale) })}</p>}
      </section>
      <section className="card stack">
        <b>{t('wk.last7')}</b>
        <div className="wk-sum">
          <span>{t('wk.tabS')}</span><b>{tot.sets} / {level.min_sets}–{level.max_sets}</b>
          <span>{t('wk.activity')}</span><b>{tot.min} / {st.act_goal} {t('wk.min')}</b>
          <span>{t('wk.stepsAvg')}</span><b>{tot.steps}</b>
          <span>{t('wk.strDays')}</span><b>{tot.strDays}</b>
          <span>{t('wk.fatigueAvg')}</span><b>{tot.rpe ? String(tot.rpe).replace('.', ',') : '—'}</b>
        </div>
        {w.over && <p className="tw-warn">{t('wk.warnOver', { n: tot.sets, lv: lvName(level, locale) })}</p>}
        {tot.rpe >= Number(st.rpe_warn) && <p className="tw-warn">{t('wk.warnTired', { n: String(tot.rpe).replace('.', ',') })}</p>}
      </section>
      <section className="card stack">
        <b>{t('wk.entries')}</b>
        {!days.length && <p className="muted">{t('wk.noEntries')}</p>}
        {days.map((d) => (
          <div key={d} className="stack">
            <span className="muted small">{new Date(d + 'T12:00:00').toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
            {logs[d].map((e) => {
              const f = field(e);
              return (
                <div key={e.id} className="stack">
                  <div className="wk-entry">
                    <span>{entryText(e, t)}{e.rpe ? <small className="muted"> · {t('wk.rpe')} {e.rpe}</small> : null}{e.src === 'class' ? <small className="muted"> · {t('trs.class')}</small> : null}</span>
                    <span className="row">
                      {f && <button type="button" className="btn-ghost btn-small" onClick={() => { setEditId(e.id); setVal(String(f[1])); }}>✎</button>}
                      <button type="button" className={'btn-danger studio-del' + (armed === e.id ? ' armed' : '')} onClick={() => del(d, e.id)}>{armed === e.id ? t('sa.deleteConfirm') : t('sa.delete')}</button>
                    </span>
                  </div>
                  {editId === e.id && f && (
                    <div className="row">
                      <input className="field" inputMode="numeric" value={val} onChange={(x) => setVal(x.target.value.replace(/\D/g, ''))} aria-label={f[0] === 'rpe' ? t('wk.rpe') : f[0] === 'min' ? t('wk.min') : t('wk.sets')} />
                      <button type="button" className="btn-primary" onClick={() => saveEdit(d, e)}>{t('sa.save')}</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </section>
    </div>
  );
}
