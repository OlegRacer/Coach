import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import WorkoutEditor from '../components/WorkoutEditor.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useMine } from '../lib/wk.js';

// Створення й правка власного тренування учня («Тренування» → «Мої тренування»).
export default function WkEdit() {
  const { id } = useParams();
  const { t } = useI18n();
  const nav = useNavigate();
  const { user } = useAuth();
  const mine = useMine(user && user.id);
  const [title, setTitle] = useState('');
  const [w, setW] = useState({ items: [] });
  const [init, setInit] = useState(!id);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (init || !id) return;
    const m = mine.list.find((x) => x.id === id);
    if (m) { setTitle(m.title); setW(m.workout); setInit(true); }
  }, [mine.list, id, init]);
  const ok = title.trim() && w.items.length > 0 && !busy;
  const save = async () => {
    setBusy(true); setErr('');
    const r = await mine.save(id || null, title, w);
    setBusy(false);
    if (r.error) { setErr(t('wp.err')); return; }
    nav('/anatomy', { replace: true });
  };
  const del = async () => {
    if (!window.confirm(t('tp.deleteAsk'))) return;
    setBusy(true);
    const r = await mine.remove(id);
    setBusy(false);
    if (r.error) { setErr(t('wp.err')); return; }
    nav('/anatomy', { replace: true });
  };
  return (
    <main className="page wide">
      <TopBar title={id ? t('wp.editTitle') : t('wp.create')} to="/anatomy" />
      <section className="card stack">
        <input className="field" maxLength={120} placeholder={t('wp.titlePh')} value={title} onChange={(e) => setTitle(e.target.value)} />
      </section>
      <WorkoutEditor value={w} onChange={setW} />
      {err && <p className="tw-warn">{err}</p>}
      <button type="button" className="btn-primary" disabled={!ok} onClick={save}>{t('wp.save')}</button>
      {id && <button type="button" className="btn-danger" disabled={busy} onClick={del}>{t('tp.delete')}</button>}
    </main>
  );
}
