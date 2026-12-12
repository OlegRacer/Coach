import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL } from '../lib/content.jsx';
import { supabase } from '../lib/supabase.js';
import { programSeq, useSectionPrograms } from '../lib/workoutPlan.js';
import { report } from '../lib/workoutSession.js';

const mmss = (n) => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');

// Тренер: як учень проходить готові тренування (відпочинок, «+15 с», переходи) і прогрес у програмах.
// Показується, поки діє ведення або поки на сервері лишились дані: їх видаляє лише тренер кнопкою.
export default function StudentWorkouts({ studentId, coaching }) {
  const { t, locale } = useI18n();
  const L = useL();
  const { user } = useAuth();
  const { section } = useContent();
  const sp = useSectionPrograms(user && user.id);
  const [rows, setRows] = useState(null);
  const [runs, setRuns] = useState([]);
  const [open, setOpen] = useState('');
  const [armed, setArmed] = useState(false);
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      supabase.from('workout_sessions').select('id, title, started_at, ended_at, data').eq('student_id', studentId).order('started_at', { ascending: false }).limit(30),
      supabase.from('program_runs').select('section_id, started_on, done').eq('student_id', studentId)
    ]);
    setRows(a.error ? [] : a.data || []);
    setRuns(b.error ? [] : b.data || []);
  }, [studentId]);
  useEffect(() => { setRows(null); setOpen(''); setMsg(''); load(); }, [load]);
  const clear = async () => {
    if (!armed) { setArmed(true); setTimeout(() => setArmed(false), 4000); return; }
    setArmed(false);
    const { error } = await supabase.rpc('clear_workout_data', { p_student: studentId });
    if (error) { setMsg(error.message); return; }
    setMsg(t('wp.cCleared'));
    load();
  };
  if (rows === null) return null;
  if (!coaching && rows.length === 0 && runs.length === 0) return null;
  const dt = (iso) => new Date(iso).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <section className="card stack wp-coach">
      <h2 className="h2">{t('wp.cTitle')}</h2>
      {runs.filter((r) => section(r.section_id)).map((r) => {
        const total = sp.map[r.section_id] ? programSeq(sp.map[r.section_id]).length : 0;
        const n = Object.keys(r.done || {}).length;
        return (
          <div key={r.section_id} className="wp-day">
            <span className="wp-day-n">{n}</span>
            <span className="wp-day-t"><b>{L(section(r.section_id).title)}</b><small>{t('wp.progress', { a: n, b: total || '?' })}</small></span>
          </div>
        );
      })}
      {rows.length === 0 && <p className="muted">{t('wp.cNone')}</p>}
      {rows.map((s) => {
        const rp = report((s.data && s.data.rests) || []);
        const mins = Math.max(1, Math.round((new Date(s.ended_at) - new Date(s.started_at)) / 60000));
        const setsN = ((s.data && s.data.ex) || []).reduce((a, e) => a + (e.sets || []).length, 0);
        const on = open === s.id;
        return (
          <div key={s.id} className="wp-rep">
            <button type="button" className="wp-rep-head" aria-expanded={on} onClick={() => setOpen(on ? '' : s.id)}>
              <span><b>{s.title}</b><small className="muted">{dt(s.started_at)} · {t('wp.cDur', { m: mins })} · {t('wp.cSets', { n: setsN })}</small></span>
              <span aria-hidden="true">{rp.plusTotal ? <em className="wp-flag y">+15 × {rp.plusTotal}</em> : null}{on ? '▴' : '▾'}</span>
            </button>
            {on && (
              <div className="stack">
                <div className="wp-tiles">
                  <div><b>{mmss(rp.restTotal)}</b><small>{t('wp.cRestSets')}</small></div>
                  <div><b>{mmss(rp.moveTotal)}</b><small>{t('wp.cMoves')}</small></div>
                  <div><b>{rp.plusTotal}</b><small>{t('wp.cPlus')}</small></div>
                  <div><b>{rp.worstMove ? mmss(rp.worstMove.actual) : '—'}</b><small>{t('wp.cLongest')}{rp.worstMove && rp.worstMove.next ? ': ' + rp.worstMove.next : ''}</small></div>
                </div>
                {rp.rows.map((r) => (
                  <div key={r.ex} className="wp-rep-ex">
                    <div className="wp-rep-t"><b>{r.ex}</b><span>{r.plus ? <em className="wp-flag y">+15 с × {r.plus}</em> : null}{r.long ? <em className="wp-flag r">{t('wp.cLong')}</em> : null}</span></div>
                    {r.avg > 0 && <div className="wp-rep-row"><span>{t('wp.cAvgRest')}</span><b>{mmss(r.avg)} ({t('wp.cPlan')} {mmss(r.planned)})</b></div>}
                    {r.move && <div className="wp-rep-row"><span>{t('wp.cMoveTo', { n: r.move.next })}</span><b>{mmss(r.move.actual)} {r.move.over > 30 ? <em className="wp-flag r">+{mmss(r.move.over)}</em> : <em className="wp-flag g">{t('wp.cNorm')}</em>}</b></div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <p className="muted small">{rows.length > 0 ? t('wp.cStored', { n: rows.length }) + '. ' : ''}{t('wp.cClearHint')}</p>
      {msg && <p className="muted small">{msg}</p>}
      {rows.length > 0 && <button type="button" className={'btn-danger' + (armed ? ' armed' : '')} onClick={clear}>{armed ? t('wp.cClearConfirm') : t('wp.cClear')}</button>}
    </section>
  );
}
