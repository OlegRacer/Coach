import { useCallback, useEffect, useState } from 'react';
import TopBar from '../components/TopBar.jsx';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { DEFAULT_CALSET, refreshLife } from '../lib/calories.js';

const LANGS = ['uk', 'en', 'zh-TW'];
// Калорії: варіанти «Робота й побут» з коефіцієнтами та параметри кроків.
export default function LifestyleAdmin() {
  const { t } = useI18n();
  const { isAdmin } = useAuth();
  const [opts, setOpts] = useState([]);
  const [st, setSt] = useState(DEFAULT_CALSET);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState('');
  const [armed, setArmed] = useState('');
  const load = useCallback(async () => {
    const a = await supabase.from('lifestyle_options').select('*').order('position').order('created_at');
    const b = await supabase.from('calorie_settings').select('*').eq('id', 1).maybeSingle();
    if (a.error) setErr(a.error.message + ' — ' + t('wk.runSql2'));
    setOpts(a.data || []);
    if (b.data) setSt(b.data);
  }, [t]);
  useEffect(() => { load(); }, [load]);
  if (!isAdmin) return <main className="page"><TopBar title={t('life.title')} to="/" /><p className="muted">{t('students.noAccess')}</p></main>;
  const done = async (q, msg) => {
    const { error } = await q;
    setErr(error ? error.message : '');
    setSaved(error ? '' : msg || '');
    await load();
    refreshLife(true);
  };
  const edit = (id, p) => setOpts((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const k2 = (v) => Number(String(v).replace(',', '.')) || 1;
  const save = (o) => done(supabase.from('lifestyle_options').update({ title: o.title, hint: o.hint, k: k2(o.k) }).eq('id', o.id), o.id);
  const move = async (i, d) => {
    const a = opts[i], b = opts[i + d];
    if (!a || !b) return;
    await supabase.from('lifestyle_options').update({ position: i + d }).eq('id', a.id);
    await supabase.from('lifestyle_options').update({ position: i }).eq('id', b.id);
    await load();
    refreshLife(true);
  };
  const confirmDel = (id) => {
    if (armed === id) { setArmed(''); done(supabase.from('lifestyle_options').delete().eq('id', id)); } else { setArmed(id); setTimeout(() => setArmed((a) => (a === id ? '' : a)), 3000); }
  };
  const add = () => done(supabase.from('lifestyle_options').insert({ position: opts.length, title: { uk: t('life.new') }, hint: {}, k: 1.2 }));
  const saveSt = () => done(supabase.from('calorie_settings').upsert({ id: 1, step_kcal: k2(st.step_kcal), base_steps: parseInt(st.base_steps, 10) || 0 }), 'st');
  return (
    <main className="page">
      <TopBar title={t('life.title')} to="/" />
      <p className="muted small">{t('life.hint')}</p>
      {err && <p className="err" role="alert">{err}</p>}
      {opts.map((o, i) => (
        <section key={o.id} className="card stack">
          <div className="row between">
            <b>{i + 1}</b>
            <span className="row">
              <button type="button" className="btn-ghost btn-small" disabled={!i} onClick={() => move(i, -1)}>↑</button>
              <button type="button" className="btn-ghost btn-small" disabled={i === opts.length - 1} onClick={() => move(i, 1)}>↓</button>
            </span>
          </div>
          {LANGS.map((lg) => (
            <input key={lg} className="field" maxLength={60} value={(o.title || {})[lg] || ''} placeholder={lg} onChange={(e) => edit(o.id, { title: { ...o.title, [lg]: e.target.value } })} />
          ))}
          {LANGS.map((lg) => (
            <input key={'h' + lg} className="field" maxLength={100} value={(o.hint || {})[lg] || ''} placeholder={t('life.descr') + ' ' + lg} onChange={(e) => edit(o.id, { hint: { ...o.hint, [lg]: e.target.value } })} />
          ))}
          <label className="stack"><span className="muted small">{t('life.k')}</span><input className="field" inputMode="decimal" value={o.k} onChange={(e) => edit(o.id, { k: e.target.value.replace(/[^\d.,]/g, '') })} /></label>
          <button type="button" className="btn-primary" onClick={() => save(o)}>{saved === o.id ? '✓ ' : ''}{t('sa.save')}</button>
          <button type="button" className={'btn-danger studio-del' + (armed === o.id ? ' armed' : '')} onClick={() => confirmDel(o.id)}>{armed === o.id ? t('sa.deleteConfirm') : t('sa.delete')}</button>
        </section>
      ))}
      <button type="button" className="btn-ghost" onClick={add}>+ {t('life.add')}</button>
      <section className="card stack">
        <h3 className="h3">{t('life.params')}</h3>
        <label className="stack"><span className="muted small">{t('life.stepKcal')}</span><input className="field" inputMode="decimal" value={st.step_kcal} onChange={(e) => setSt({ ...st, step_kcal: e.target.value.replace(/[^\d.,]/g, '') })} /></label>
        <label className="stack"><span className="muted small">{t('life.baseSteps')}</span><input className="field" inputMode="numeric" value={st.base_steps} onChange={(e) => setSt({ ...st, base_steps: e.target.value.replace(/\D/g, '') })} /></label>
        <button type="button" className="btn-primary" onClick={saveSt}>{saved === 'st' ? '✓ ' : ''}{t('sa.save')}</button>
        <p className="muted small">{t('tradm.refresh')}</p>
      </section>
    </main>
  );
}
