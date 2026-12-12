import { useEffect, useState } from 'react';
import TopBar from '../components/TopBar.jsx';
import WorkoutEditor from '../components/WorkoutEditor.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL } from '../lib/content.jsx';
import { supabase } from '../lib/supabase.js';
import { hasItems, normWorkout, useSectionWorkouts } from '../lib/workoutPlan.js';

// Тренер: тренування розділу. Розділ (назва, іконка, доступ, пакети) створюється як завжди; тут задається його тренування.
export default function AdminWorkouts() {
  const { t } = useI18n();
  const L = useL();
  const { user, isAdmin } = useAuth();
  const { rawSections } = useContent();
  const sw = useSectionWorkouts(user && user.id);
  const [sid, setSid] = useState('');
  const [w, setW] = useState({ items: [] });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const secs = rawSections.filter((s) => s.kind === 'exercises');
  const chain = (s) => { const out = []; let c = s; const seen = new Set(); while (c && !seen.has(c.id)) { seen.add(c.id); out.unshift(L(c.title)); c = c.parent_id ? rawSections.find((x) => x.id === c.parent_id) : null; } return out.join(' › '); };
  useEffect(() => { setW(sid && sw.map[sid] ? sw.map[sid] : { items: [] }); setMsg(''); }, [sid]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!isAdmin) return <main className="page"><TopBar title={t('wp.adminTitle')} /></main>;
  const save = async () => {
    setBusy(true); setMsg('');
    const { error } = await supabase.from('section_workouts').upsert({ section_id: sid, workout: normWorkout(w), updated_at: new Date().toISOString() });
    setBusy(false);
    if (error) { setMsg(`${error.code || ''} ${error.message}`); return; }
    setMsg(t('wp.saved'));
    sw.reload();
  };
  const clear = async () => {
    setBusy(true);
    const { error } = await supabase.from('section_workouts').delete().eq('section_id', sid);
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    setW({ items: [] }); setMsg(t('wp.saved')); sw.reload();
  };
  return (
    <main className="page wide">
      <TopBar title={t('wp.adminTitle')} />
      <section className="card stack">
        <p className="muted small">{t('wp.adminHint')}</p>
        <select className="field" value={sid} onChange={(e) => setSid(e.target.value)}>
          <option value="">{t('wp.pickSection')}</option>
          {secs.map((s) => <option key={s.id} value={s.id}>{(hasItems(sw.map[s.id]) ? '● ' : '') + chain(s)}</option>)}
        </select>
      </section>
      {sid && (
        <>
          <WorkoutEditor value={w} onChange={setW} />
          {msg && <p className="muted small">{msg}</p>}
          <button type="button" className="btn-primary" disabled={busy || w.items.length === 0} onClick={save}>{t('wp.save')}</button>
          {hasItems(sw.map[sid]) && <button type="button" className="btn-danger" disabled={busy} onClick={clear}>{t('wp.clear')}</button>}
        </>
      )}
    </main>
  );
}
