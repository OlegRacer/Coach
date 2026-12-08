import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useI18n } from '../i18n/index.jsx';
import BodyStats from '../components/BodyStats.jsx';
import PhotoCompare from '../components/PhotoCompare.jsx';
import { bodyOf } from '../lib/calories.js';
import { listPhotos } from '../lib/body.js';

// Тренер: заміри й фото учня (лише якщо учень дозволив — це перевіряє база).
export default function StudentBody({ studentId, details, coaching }) {
  const { t, locale } = useI18n();
  const [list, setList] = useState(null);
  const [wts, setWts] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [see, setSee] = useState(true);
  const [err, setErr] = useState('');
  const b = bodyOf(details);
  useEffect(() => {
    let off = false;
    (async () => {
      const [a, s, w] = await Promise.all([
        supabase.from('body_log').select('day,vals').eq('user_id', studentId).order('day'),
        supabase.from('body_settings').select('coach_see').eq('user_id', studentId).maybeSingle(),
        supabase.from('weight_log').select('day,kg').eq('user_id', studentId)
      ]);
      if (off) return;
      if (a.error) { setErr(a.error.message + ' — ' + t('wk.runSql')); setList([]); return; }
      setSee(!(s.data && s.data.coach_see === false));
      setList((a.data || []).map((r) => ({ day: r.day, v: r.vals || {} })));
      setWts((w.data || []).map((r) => ({ day: r.day, kg: Number(r.kg) })));
      try { const p = await listPhotos(studentId); if (!off) setPhotos(p); } catch { /* немає доступу */ }
    })();
    return () => { off = true; };
  }, [studentId, t]);
  if (list === null) return <p className="muted small">…</p>;
  const weightAt = (day) => {
    if (!wts.length) return b.weight;
    let best = wts[0];
    wts.forEach((w) => { if (Math.abs(new Date(w.day) - new Date(day)) < Math.abs(new Date(best.day) - new Date(day))) best = w; });
    return best.kg;
  };
  const wsorted = [...wts].sort((a, c) => (a.day < c.day ? 1 : -1));
  return (
    <div className="stack bd-page">
      {err && <p className="err" role="alert">{err}</p>}
      {coaching && (
        <div className="sd-box">
          <div className="sd-lbl">{t('ob.weight')}</div>
          {!wsorted.length && <b>{b.weight || '—'}</b>}
          {wsorted.slice(0, 10).map((w) => (
            <div className="sd-line" key={w.day}>
              <span>{new Date(w.day).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              <b>{w.kg}</b>
            </div>
          ))}
        </div>
      )}
      {!see && <p className="muted small">{t('body.hidden')}</p>}
      {see && <BodyStats list={list} gender={b.gender} height={b.height} weightAt={weightAt} />}
      {see && photos.length > 0 && <PhotoCompare photos={photos} />}
    </div>
  );
}
