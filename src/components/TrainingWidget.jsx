import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import WorkoutSheet from './WorkoutSheet.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { dayStr } from '../lib/diary.js';
import { iso, slotsOn, useSchedule } from '../lib/schedule.js';
import { addEntry, credited, lvName, myTotals, skip, skipped, warnings, useTraining } from '../lib/workouts.js';

const hm = (d) => d.getHours() * 60 + d.getMinutes();
const toMin = (s) => { const [h, m] = String(s).split(':'); return (parseInt(h, 10) || 0) * 60 + (parseInt(m, 10) || 0); };

// Заняття з розкладу, які вже закінчилися (сьогодні й вчора) і ще не зараховані
export function usePendingClasses(tick) {
  const { mine, classes } = useSchedule();
  return useMemo(() => {
    const now = new Date();
    const out = [];
    [1, 0].forEach((back) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
      const list = slotsOn(mine.filter((x) => !x.challenge), d);
      list.forEach((s) => {
        const cls = s.class_id ? classes.find((c) => c.id === s.class_id) : null;
        const type = s.personal ? s.wtype : cls && cls.kind;
        if (type !== 'strength' && type !== 'activity') return;
        if (s.personal && s.start_time === '00:00') return;
        const end = toMin(s.start_time) + (s.duration_min || 60);
        if (back === 0 && end > hm(now)) return;
        const key = `${s.id}@${iso(d)}`;
        if (credited(iso(d), key) || skipped(key)) return;
        out.push({
          key,
          day: iso(d),
          title: (cls && cls.name) || s.title || '',
          type,
          n: type === 'strength' ? (cls && cls.sets) || 12 : 0,
          min: type === 'activity' ? s.duration_min || 60 : 0,
          int: (cls && cls.intensity) || 'm'
        });
      });
    });
    return out;
  }, [mine, classes, tick]); // eslint-disable-line react-hooks/exhaustive-deps
}

function ClassConfirm({ c }) {
  const { t } = useI18n();
  const [n, setN] = useState(c.n);
  const [int, setInt] = useState(c.int);
  const done = () => {
    if (c.type === 'strength') addEntry(c.day, { kind: 's', src: 'class', key: c.key, name: c.title, n });
    else addEntry(c.day, { kind: 'a', src: 'class', key: c.key, name: c.title, min: c.min, int });
  };
  return (
    <div className="tw-class">
      <button type="button" className="tw-skip" aria-label={t('wk.skip')} onClick={() => skip(c.key)}>✕</button>
      <b>{t('wk.classAsk', { n: c.title })}</b>
      {c.type === 'strength' ? (
        <div className="tw-step">
          <button type="button" aria-label="−" onClick={() => setN(Math.max(1, n - 1))}>−</button>
          <span>{t('wk.classSets', { n })}</span>
          <button type="button" aria-label="+" onClick={() => setN(Math.min(60, n + 1))}>+</button>
        </div>
      ) : (
        <div className="chips">
          <span className="muted small">{t('wk.classMin', { n: c.min })}</span>
          <button type="button" className={'chip' + (int === 'm' ? ' active' : '')} onClick={() => setInt('m')}>{t('wk.intM')}</button>
          <button type="button" className={'chip' + (int === 'h' ? ' active' : '')} onClick={() => setInt('h')}>{t('wk.intH')}</button>
        </div>
      )}
      <button type="button" className="btn-primary" onClick={done}>{t('wk.credit')}</button>
    </div>
  );
}

const Ring = ({ pct, label }) => (
  <span className="tw-ring" style={{ '--p': Math.min(100, Math.max(0, pct)) + '%' }}><span>{label}</span></span>
);

// Тижневе навантаження: силові (підходи в коридорі рівня), активність (хвилини), кроки.
export default function TrainingWidget() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const tr = useTraining(user);
  const [rec, setRec] = useState(false);
  const pend = usePendingClasses(tr.tick);
  const tot = myTotals(dayStr());
  const { level, settings } = tr;
  const w = warnings(tot, level, settings, tr.rpeOn);
  const scale = Math.max(level.max_sets * 1.5, tot.sets, 10);
  const pct = (v) => Math.min(100, (v / scale) * 100);
  const lvTitle = lvName(level, locale);
  return (
    <section className="card cw-card tw-card" aria-label={t('wk.title')}>
      <div className="cw-head">
        <h2 className="cw-title">{t('wk.title')}</h2>
        <div className="cw-acts">
          <button type="button" className="cw-round" aria-label={t('wk.record')} onClick={() => setRec(true)}><Icon name="plus" size={20} /></button>
          <Link to="/training" className="cw-round" aria-label={t('wk.open')}><Icon name="chevron" size={20} /></Link>
        </div>
      </div>
      <Link to="/training" className="tw-main">
        <span className="tw-row">
          <b>{t('wk.week')}</b>
          <span className="tw-lv">{level.emoji} {lvTitle}</span>
        </span>
        <span className="tw-row tw-end">
          <span><span className="tw-big">{tot.sets}</span> <span className="muted">{t('wk.sets')}</span></span>
          <span className="muted small">{t('wk.rec', { a: level.min_sets, b: level.max_sets })}</span>
        </span>
        <span className="tw-bar"><i className="tw-zone" style={{ left: pct(level.min_sets) + '%', width: pct(level.max_sets) - pct(level.min_sets) + '%' }} /><i className={'tw-fill' + (w.over ? ' over' : '')} style={{ width: pct(tot.sets) + '%' }} /></span>
        {tr.rpeOn && tot.rpe > 0 && <span className="muted small">{t('wk.fatigueWeek', { n: String(tot.rpe).replace('.', ',') })}</span>}
        {(w.over || w.tired) && (
          <span className="tw-warn">
            {w.over && <span>{t('wk.warnOver', { n: tot.sets, lv: lvTitle })}</span>}
            {w.tired && <span>{t('wk.warnTired', { n: String(tot.rpe).replace('.', ',') })}</span>}
          </span>
        )}
      </Link>
      <div className="tw-pair">
        <Link to="/training" className="tw-mini"><b>{t('wk.activity')}</b>
          <span className="tw-mini-in"><Ring pct={(tot.min / settings.act_goal) * 100} label={tot.min} /><span className="muted small">{t('wk.of', { n: settings.act_goal })}</span></span></Link>
        <Link to="/training" className="tw-mini"><b>{t('wk.steps')}</b>
          <span className="tw-mini-in"><Ring pct={(tot.steps / settings.steps_goal) * 100} label={tot.steps >= 1000 ? (tot.steps / 1000).toFixed(1).replace('.', ',') + 'к' : tot.steps} /><span className="muted small">{t('wk.stepsOf', { n: settings.steps_goal >= 1000 ? Math.round(settings.steps_goal / 1000) + 'к' : settings.steps_goal })}</span></span></Link>
      </div>
      {pend.map((c) => <ClassConfirm key={c.key} c={c} />)}
      <button type="button" className="btn-primary tw-rec" onClick={() => setRec(true)}>+ {t('wk.record')}</button>
      <WorkoutSheet open={rec} onClose={() => setRec(false)} />
    </section>
  );
}
