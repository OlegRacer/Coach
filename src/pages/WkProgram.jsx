import { Link, useNavigate, useParams } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { estMin, hasProgram, programDates, programSeq, todayISO } from '../lib/workoutPlan.js';
import { useBody, usePrograms, useRun } from '../lib/wk.js';

// Програма з кількох тренувань: по черзі, наступні закриті замком. «За календарем»: дати з'являються після першого тренування.
export default function WkProgram() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t, locale } = useI18n();
  const { user, isAdmin } = useAuth();
  const pg = usePrograms(user && user.id);
  const meta = pg.list.find((x) => x.id === id);
  const b = useBody(id, user && user.id);
  const pr = useRun(user && user.id, id);
  const prog = b.body;
  if (b.loading) return <main className="page"><TopBar title="" to="/anatomy" /></main>;
  if (!prog || !hasProgram(prog)) {
    return <main className="page"><TopBar title={meta ? meta.title : t('wp.programs')} to="/anatomy" /><p className="muted">{b.locked ? t('tp.closed') : t('wp.noProgram')}</p></main>;
  }
  const seq = programSeq(prog);
  const done = pr.run.done || {};
  const cur = seq.findIndex((x) => !done[x.idx]);
  const cal = prog.mode === 'cal';
  const dates = cal && pr.run.started ? programDates(prog, pr.run.started, seq.length) : [];
  const today = todayISO();
  const fmt = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'numeric' });
  const pct = Math.round((seq.filter((x) => done[x.idx]).length / seq.length) * 100);
  const wOf = (wid) => prog.workouts.find((w) => w.id === wid);
  const go = (idx) => nav(`/workout/p/${id}~${idx}`);
  return (
    <main className="page wide">
      <TopBar title={meta ? meta.title : t('wp.programs')} to="/anatomy" />
      {meta && <span className={'tp-lv ' + meta.level} style={{ alignSelf: 'flex-start' }}>{t('tp.lv.' + meta.level)}</span>}
      <p className="muted small">{cal ? t('wp.modeCalHint') : t('wp.modeFreeHint')}</p>
      <div className="wp-bar" aria-label={pct + '%'}><i style={{ width: pct + '%' }} /></div>
      <p className="muted small">{t('wp.progress', { a: seq.filter((x) => done[x.idx]).length, b: seq.length })}</p>
      {cal && !pr.run.started && <p className="wp-note-t">{t('wp.calStartHint')}</p>}
      {prog.weeks.map((wk, wi) => {
        if (!wk.length) return null;
        const mine = seq.filter((x) => x.week === wi);
        return (
          <section key={wi} className="stack">
            <div className="wp-week"><span>{t('wp.week', { n: wi + 1 })}</span><span>{mine.filter((x) => done[x.idx]).length} / {mine.length}</span></div>
            {mine.map((x) => {
              const w = wOf(x.wid);
              if (!w) return null;
              const dn = !!done[x.idx];
              const isCur = x.idx === cur;
              const date = dates[x.idx];
              const late = isCur && date && date < today;
              const sub = dn ? `${t('wp.passed')} · ${fmt(done[x.idx])}` : date ? `${date === today ? t('wp.todayL') : fmt(date)}${late ? ' · ' + t('wp.missed') : ''}` : isCur ? t('wp.nextInLine') : t('wp.opensAfter');
              return (
                <div key={x.idx} className={'wp-day' + (dn ? ' done' : '') + (isCur ? ' cur' : '') + (!dn && !isCur ? ' lock' : '')}>
                  <span className="wp-day-n">{dn ? '✓' : isCur ? x.idx + 1 : '🔒'}</span>
                  <span className="wp-day-t"><b>{w.title || t('wp.workoutN', { n: x.idx + 1 })}</b><small>{sub} · {t('wp.exCount', { n: w.items.length })} · {t('wp.minAbout', { n: estMin(w.items) })}</small></span>
                  {isCur && <button type="button" className="btn-primary" onClick={() => go(x.idx)}>{t('wp.start')}</button>}
                </div>
              );
            })}
          </section>
        );
      })}
      {cur < 0 && <p className="wp-note-t">🎉 {t('wp.programDone')}</p>}
      {(pr.run.started || Object.keys(done).length > 0) && <button type="button" className="btn-ghost" onClick={() => { if (window.confirm(t('wp.resetAsk'))) pr.reset(); }}>{t('wp.resetProgram')}</button>}
      {isAdmin && <Link className="link-btn small" to={`/admin/wk/${id}`}>{t('tp.editProgram')}</Link>}
    </main>
  );
}
