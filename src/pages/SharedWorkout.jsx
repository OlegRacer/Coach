import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent } from '../lib/content.jsx';
import { estMin, newKey, normWorkout, useMyWorkouts } from '../lib/workoutPlan.js';
import { loadShare, setPending } from '../lib/workoutShare.js';

// Тренування, яким поділились по посиланню: показуємо склад і даємо додати копію до себе.
export default function SharedWorkout() {
  const { token } = useParams();
  const { t } = useI18n();
  const nav = useNavigate();
  const { user, ready } = useAuth();
  const { exercise } = useContent();
  const mine = useMyWorkouts(user && user.id);
  const [st, setSt] = useState({ loading: true });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!ready) return;
    if (!user) { setPending(token); setSt({ guest: true }); return; }
    let on = true;
    loadShare(token).then((r) => { if (on) setSt(r.error ? { error: true } : r.data ? { ...r.data, workout: normWorkout(r.data.workout) } : { gone: true }); });
    return () => { on = false; };
  }, [ready, user, token]);
  const add = async () => {
    setBusy(true); setErr('');
    const r = await mine.save(null, st.title, { items: st.workout.items.map((x) => ({ ...x, k: newKey() })) });
    setBusy(false);
    if (r.error) { setErr(t('wp.err')); return; }
    nav('/workouts', { replace: true });
  };
  const body = () => {
    if (st.loading) return <p className="muted">…</p>;
    if (st.guest) return <p className="muted">{t('wp.shareLogin')}</p>;
    if (st.error) return <p className="muted">{t('wp.err')}</p>;
    if (st.gone) return <p className="muted">{t('wp.shareGone')}</p>;
    return (
      <section className="wp-glass wp-card">
        <small className="muted">{st.owner ? t('wp.sharedBy', { n: st.owner }) : t('wp.sharedAnon')}</small>
        <h2 className="h2">{st.title}</h2>
        <small className="muted">{t('wp.exCount', { n: st.workout.items.length })} · {t('wp.minAbout', { n: estMin(st.workout.items) })}</small>
        <div className="wp-share-list">
          {st.workout.items.map((x) => {
            const e = x.id ? exercise(x.id) : null;
            const locked = !!x.id && (!e || e.locked);
            return (
              <div key={x.k} className="wp-share-row">
                <b>{x.n}</b>
                <small className="muted">{x.mode === 'time' ? `${x.sets} × ${x.sec} ${t('wp.s')}` : `${x.sets} × ${x.reps}${x.kg ? ' · ' + x.kg + ' ' + t('wp.kgS') : ''}`}</small>
                {locked && <small className="wp-lock">🔒 {t('wp.videoLocked')}</small>}
              </div>
            );
          })}
        </div>
        {st.workout.items.some((x) => x.id && (!exercise(x.id) || exercise(x.id).locked)) && <p className="wp-note-t">{t('wp.shareLockNote')}</p>}
        {err && <p className="tw-warn">{err}</p>}
        <button type="button" className="btn-primary" disabled={busy} onClick={add}>{t('wp.addToMine')}</button>
        <p className="muted small">{t('wp.shareCopyNote')}</p>
      </section>
    );
  };
  return <main className="page wide"><TopBar title={t('wp.sharedTitle')} to="/workouts" />{body()}</main>;
}
