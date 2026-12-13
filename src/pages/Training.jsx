import { useState } from 'react';
import { Link } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import WorkoutSheet from '../components/WorkoutSheet.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { dayStr } from '../lib/diary.js';
import { chooseLevel, entryText, getEntries, lastDays, lvName, myTotals, removeEntry, warnings, useTraining } from '../lib/workouts.js';

// Тренування учня: мій рівень (коридор підходів), підсумок за 7 днів і записи.
export default function Training() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const tr = useTraining(user);
  const [rec, setRec] = useState(() => { try { const p = JSON.parse(sessionStorage.getItem('wk:pick') || 'null'); return !!(p && p.add); } catch { return false; } });
  const [armed, setArmed] = useState('');
  const tot = myTotals(dayStr());
  const { level, levels, settings } = tr;
  const w = warnings(tot, level, settings, tr.rpeOn);
  const days = lastDays(7).reverse();
  const toggleRpe = () => {
    try { localStorage.setItem('work:rpe', tr.rpeOn ? '0' : '1'); } catch { /* ignore */ }
    window.dispatchEvent(new Event('work-change'));
  };
  const del = (day, id) => {
    if (armed === id) { setArmed(''); removeEntry(day, id); } else { setArmed(id); setTimeout(() => setArmed((a) => (a === id ? '' : a)), 3000); }
  };
  return (
    <main className="page wide">
      <TopBar title={t('wk.title')} />
      <Link to="/anatomy" className="wp-glass wp-entry">
        <span className="wp-entry-i" aria-hidden="true">▶</span>
        <span className="wp-entry-t"><b>{t('wp.title')}</b><small className="muted">{t('wp.entryHint')}</small></span>
        <span aria-hidden="true">›</span>
      </Link>

      <section className="card stack">
        <h2 className="h2">{t('wk.level')}</h2>
        <p className="muted small">{t('wk.levelHint')}</p>
        <div className="wk-levels">
          {levels.map((l, i) => (
            <button key={l.id} type="button" className={'wk-lv' + (l.id === level.id ? ' on' : '')} aria-pressed={l.id === level.id} onClick={() => chooseLevel(user, l.id)}>
              <span className="wk-lv-e">{l.emoji}</span>
              <span className="wk-lv-t"><b>{i + 1} · {lvName(l, locale)}</b><small className="muted">{t('wk.perWeek', { a: l.min_sets, b: l.max_sets })}</small></span>
            </button>
          ))}
        </div>
        {tr.setBy === 'coach' && <p className="muted small">{t('wk.byCoach')}</p>}
        {!tr.chosen && tr.setBy !== 'coach' && <p className="muted small">{t('wk.chooseHint')}</p>}
      </section>

      <section className="card stack">
        <h2 className="h2">{t('wk.last7')}</h2>
        <div className="wk-sum">
          <span>{t('wk.tabS')}</span><b>{tot.sets} / {level.min_sets}–{level.max_sets}</b>
          <span>{t('wk.activity')}</span><b>{tot.min} / {settings.act_goal} {t('wk.min')}</b>
          <span>{t('wk.stepsAvg')}</span><b>{tot.steps} / {settings.steps_goal}</b>
          <span>{t('wk.strDays')}</span><b>{tot.strDays}</b>
          {tr.rpeOn && <><span>{t('wk.fatigueAvg')}</span><b>{tot.rpe ? String(tot.rpe).replace('.', ',') : '—'}</b></>}
        </div>
        {w.over && <p className="tw-warn">{t('wk.warnOver', { n: tot.sets, lv: lvName(level, locale) })}</p>}
        {w.tired && <p className="tw-warn">{t('wk.warnTired', { n: String(tot.rpe).replace('.', ',') })}</p>}
        <button type="button" className="btn-primary" onClick={() => setRec(true)}>+ {t('wk.record')}</button>
        {!tr.coachOn && (
          <label className="access-row">
            <input type="checkbox" checked={tr.rpeOn} onChange={toggleRpe} />
            <span>{t('wk.rpeToggle')}</span>
          </label>
        )}
      </section>

      <section className="card stack">
        <h2 className="h2">{t('wk.entries')}</h2>
        {days.every((d) => !getEntries(d).filter((e) => e.src !== 'mark').length) && <p className="muted">{t('wk.noEntries')}</p>}
        {days.map((d) => getEntries(d).some((e) => e.src !== 'mark') && (
          <div key={d} className="stack">
            <span className="muted small">{new Date(d + 'T12:00:00').toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
            {getEntries(d).filter((e) => e.src !== 'mark').map((e) => (
              <div key={e.id} className="wk-entry">
                <span>{entryText(e, t)}{e.rpe ? <small className="muted"> · {t('wk.rpe')} {e.rpe}</small> : null}</span>
                <button type="button" className={'btn-danger studio-del' + (armed === e.id ? ' armed' : '')} onClick={() => del(d, e.id)}>{armed === e.id ? t('sa.deleteConfirm') : t('sa.delete')}</button>
              </div>
            ))}
          </div>
        ))}
      </section>
      <WorkoutSheet open={rec} onClose={() => setRec(false)} tab0="a" only="a" />
    </main>
  );
}
