import { useCallback, useEffect, useState } from 'react';
import TopBar from '../components/TopBar.jsx';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { DEFAULT_SETTINGS, refreshCfg } from '../lib/workouts.js';

const LANGS = ['uk', 'en', 'zh-TW'];
// Тренування: рівні тренованості (назва, емодзі, коридор підходів на тиждень) і цілі.
export default function TrainingAdmin() {
  const { t } = useI18n();
  const { user, isAdmin } = useAuth();
  const [levels, setLevels] = useState([]);
  const [st, setSt] = useState(DEFAULT_SETTINGS);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState('');
  const [armed, setArmed] = useState('');
  const load = useCallback(async () => {
    const a = await supabase.from('training_levels').select('*').order('position').order('created_at');
    const b = await supabase.from('training_settings').select('*').eq('id', 1).maybeSingle();
    if (a.error) setErr(a.error.message + ' — ' + t('wk.runSql'));
    setLevels(a.data || []);
    if (b.data) setSt(b.data);
  }, [t]);
  useEffect(() => { load(); }, [load]);
  if (!isAdmin) return <main className="page"><TopBar title={t('tradm.title')} to="/" /><p className="muted">{t('students.noAccess')}</p></main>;
  const done = async (q, msg) => {
    const { error } = await q;
    setErr(error ? error.message : '');
    setSaved(error ? '' : msg || '');
    await load();
    refreshCfg(user, true);
  };
  const edit = (id, p) => setLevels((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const save = (l) => done(supabase.from('training_levels').update({ title: l.title, emoji: l.emoji, min_sets: parseInt(l.min_sets, 10) || 0, max_sets: parseInt(l.max_sets, 10) || 0 }).eq('id', l.id), l.id);
  const move = async (i, d) => {
    const a = levels[i], b = levels[i + d];
    if (!a || !b) return;
    await supabase.from('training_levels').update({ position: i + d }).eq('id', a.id);
    await supabase.from('training_levels').update({ position: i }).eq('id', b.id);
    await load();
    refreshCfg(user, true);
  };
  const confirmDel = (id) => {
    if (armed === id) { setArmed(''); done(supabase.from('training_levels').delete().eq('id', id)); } else { setArmed(id); setTimeout(() => setArmed((a) => (a === id ? '' : a)), 3000); }
  };
  const add = () => done(supabase.from('training_levels').insert({ position: levels.length, title: { uk: t('tradm.newLevel') }, emoji: '⭐', min_sets: 0, max_sets: 20 }));
  const saveSt = () => done(supabase.from('training_settings').upsert({ id: 1, act_goal: parseInt(st.act_goal, 10) || 150, steps_goal: parseInt(st.steps_goal, 10) || 10000, rpe_warn: Number(String(st.rpe_warn).replace(',', '.')) || 8 }), 'st');
  return (
    <main className="page">
      <TopBar title={t('tradm.title')} to="/" />
      <p className="muted small">{t('tradm.hint')}</p>
      {err && <p className="err" role="alert">{err}</p>}
      {levels.map((l, i) => (
        <section key={l.id} className="card stack">
          <div className="row between">
            <b>{i + 1}</b>
            <span className="row">
              <button type="button" className="btn-ghost btn-small" disabled={!i} onClick={() => move(i, -1)}>↑</button>
              <button type="button" className="btn-ghost btn-small" disabled={i === levels.length - 1} onClick={() => move(i, 1)}>↓</button>
            </span>
          </div>
          <div className="row">
            <input className="field" style={{ width: 70, textAlign: 'center' }} maxLength={8} value={l.emoji || ''} onChange={(e) => edit(l.id, { emoji: e.target.value })} aria-label={t('tradm.emoji')} />
            <input className="field" maxLength={40} value={(l.title || {}).uk || ''} placeholder="UA" onChange={(e) => edit(l.id, { title: { ...l.title, uk: e.target.value } })} />
          </div>
          {LANGS.slice(1).map((lg) => (
            <input key={lg} className="field" maxLength={40} value={(l.title || {})[lg] || ''} placeholder={lg} onChange={(e) => edit(l.id, { title: { ...l.title, [lg]: e.target.value } })} />
          ))}
          <div className="row">
            <label className="stack"><span className="muted small">{t('tradm.min')}</span><input className="field" inputMode="numeric" value={l.min_sets} onChange={(e) => edit(l.id, { min_sets: e.target.value.replace(/\D/g, '') })} /></label>
            <label className="stack"><span className="muted small">{t('tradm.max')}</span><input className="field" inputMode="numeric" value={l.max_sets} onChange={(e) => edit(l.id, { max_sets: e.target.value.replace(/\D/g, '') })} /></label>
          </div>
          <button type="button" className="btn-primary" onClick={() => save(l)}>{saved === l.id ? '✓ ' : ''}{t('sa.save')}</button>
          <button type="button" className={'btn-danger studio-del' + (armed === l.id ? ' armed' : '')} onClick={() => confirmDel(l.id)}>{armed === l.id ? t('sa.deleteConfirm') : t('sa.delete')}</button>
        </section>
      ))}
      <button type="button" className="btn-ghost" onClick={add}>+ {t('tradm.addLevel')}</button>
      <section className="card stack">
        <h3 className="h3">{t('tradm.goals')}</h3>
        <label className="stack"><span className="muted small">{t('tradm.actGoal')}</span><input className="field" inputMode="numeric" value={st.act_goal} onChange={(e) => setSt({ ...st, act_goal: e.target.value.replace(/\D/g, '') })} /></label>
        <label className="stack"><span className="muted small">{t('tradm.stepsGoal')}</span><input className="field" inputMode="numeric" value={st.steps_goal} onChange={(e) => setSt({ ...st, steps_goal: e.target.value.replace(/\D/g, '') })} /></label>
        <label className="stack"><span className="muted small">{t('tradm.rpeWarn')}</span><input className="field" inputMode="decimal" value={st.rpe_warn} onChange={(e) => setSt({ ...st, rpe_warn: e.target.value.replace(/[^\d.,]/g, '') })} /></label>
        <button type="button" className="btn-primary" onClick={saveSt}>{saved === 'st' ? '✓ ' : ''}{t('sa.save')}</button>
        <p className="muted small">{t('tradm.refresh')}</p>
      </section>
    </main>
  );
}
