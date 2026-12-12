import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL } from '../lib/content.jsx';
import { shareWorkout, takePending } from '../lib/workoutShare.js';
import { flushSessions } from '../lib/workoutSession.js';
import { estMin, hasItems, hasProgram, newKey, programSeq, useMyWorkouts, useSectionPrograms, useSectionWorkouts } from '../lib/workoutPlan.js';

const started = (kind, id) => { try { return !!localStorage.getItem(`wp:run:${kind}:${id}`); } catch { return false; } };

// Готові тренування: від тренера (у розділах) і власні.
export default function Workouts() {
  const { t } = useI18n();
  const L = useL();
  const nav = useNavigate();
  const { user, isAdmin } = useAuth();
  const { section } = useContent();
  const sw = useSectionWorkouts(user && user.id);
  const mine = useMyWorkouts(user && user.id);
  const sp = useSectionPrograms(user && user.id);
  const progs = Object.keys(sp.map).filter((id) => hasProgram(sp.map[id]) && section(id));
  const doneN = (id) => { try { return Object.keys((JSON.parse(localStorage.getItem(`prg:run:${user ? user.id : 'guest'}:${id}`)) || {}).done || {}).length; } catch { return 0; } };
  const [armed, setArmed] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => { if (!user) return; const tk = takePending(); if (tk) nav(`/t/${tk}`, { replace: true }); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (user) flushSessions(user.id); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  const share = async (m) => {
    setNote('');
    const r = await shareWorkout(m.title, m.workout, t('wp.shareText', { n: m.title, c: m.workout.items.length }));
    if (r === 'copied') setNote(t('wp.linkCopied'));
    else if (r === 'error') setNote(t('wp.err'));
  };
  const coach = Object.keys(sw.map).filter((id) => hasItems(sw.map[id]) && section(id));
  const del = async (id) => {
    if (armed !== id) { setArmed(id); setTimeout(() => setArmed((a) => (a === id ? '' : a)), 3000); return; }
    setArmed('');
    await mine.remove(id);
  };
  const copy = async (sid) => {
    const s = section(sid);
    const w = sw.map[sid];
    if (!s || !w) return;
    const r = await mine.save(null, L(s.title), { items: w.items.map((x) => ({ ...x, k: newKey() })) });
    if (r.id) nav(`/workouts/edit/${r.id}`);
  };
  return (
    <main className="page wide">
      <TopBar title={t('wp.title')} />
      {progs.length > 0 && (
        <section className="stack">
          <h2 className="h2">{t('wp.programs')}</h2>
          {progs.map((id) => {
            const total = programSeq(sp.map[id]).length;
            const n = doneN(id);
            return (
              <Link key={id} to={`/program/${id}`} className="wp-glass wp-card wp-card-main">
                <b>{L(section(id).title)}</b>
                <small className="muted">{t('wp.progress', { a: n, b: total })}</small>
                <div className="wp-bar"><i style={{ width: Math.round((n / total) * 100) + '%' }} /></div>
              </Link>
            );
          })}
        </section>
      )}
      <section className="stack">
        <h2 className="h2">{t('wp.fromCoach')}</h2>
        {coach.length === 0 && <p className="muted">{t('wp.noneCoach')}</p>}
        {coach.map((id) => {
          const w = sw.map[id];
          return (
            <div key={id} className="wp-glass wp-card">
              <Link to={`/workout/s/${id}`} className="wp-card-main">
                <b>{L(section(id).title)}</b>
                <small className="muted">{t('wp.exCount', { n: w.items.length })} · {t('wp.minAbout', { n: estMin(w.items) })}</small>
              </Link>
              <div className="wp-card-act">
                <Link to={`/workout/s/${id}`} className="btn-primary">{started('s', id) ? t('wp.resume') : t('wp.start')}</Link>
                {!isAdmin && <button type="button" className="btn-ghost" onClick={() => copy(id)}>{t('wp.copy')}</button>}
              </div>
            </div>
          );
        })}
      </section>
      <section className="stack">
        <h2 className="h2">{t('wp.mine')}</h2>
        <Link to="/workouts/new" className="btn-ghost wp-create">+ {t('wp.create')}</Link>
        {note && <p className="muted small" role="status">{note}</p>}
        {mine.list.length === 0 && <p className="muted">{t('wp.noneMine')}</p>}
        {mine.list.map((m) => (
          <div key={m.id} className="wp-glass wp-card">
            <Link to={`/workout/m/${m.id}`} className="wp-card-main">
              <b>{m.title}</b>
              <small className="muted">{t('wp.exCount', { n: m.workout.items.length })} · {t('wp.minAbout', { n: estMin(m.workout.items) })}</small>
            </Link>
            <div className="wp-card-act">
              <Link to={`/workout/m/${m.id}`} className="btn-primary">{started('m', m.id) ? t('wp.resume') : t('wp.start')}</Link>
              <Link to={`/workouts/edit/${m.id}`} className="btn-ghost">{t('wp.edit')}</Link>
              <button type="button" className="btn-ghost" onClick={() => share(m)}>{t('wp.share')}</button>
              <button type="button" className={'btn-danger' + (armed === m.id ? ' armed' : '')} onClick={() => del(m.id)}>{armed === m.id ? t('sa.deleteConfirm') : t('sa.delete')}</button>
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}
