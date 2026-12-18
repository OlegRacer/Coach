import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';
import WorkoutSheet from './WorkoutSheet.jsx';
import FatigueSheet from './FatigueSheet.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { dayStr } from '../lib/diary.js';
import { iso, slotsOn, useSchedule } from '../lib/schedule.js';
import { addEntry, credited, lvName, myTotals, skip, skipped, useTraining, weekVol } from '../lib/workouts.js';
import { lastSore, useSore } from '../lib/soreness.js';
import { syncFatigue, useFatigue, weekFatigue } from '../lib/fatigue.js';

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

// Тижневе навантаження: активність (хвилини) і кроки; нижче втома й крепатура. Тренування додаються через розклад.
export default function TrainingWidget() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const tr = useTraining(user);
  useSore();
  const [sheet, setSheet] = useState('');
  const fatToday = useFatigue();
  useEffect(() => {
    if (!user) return undefined;
    syncFatigue(user.id);
    const on = () => document.visibilityState === 'visible' && syncFatigue(user.id);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [user]);
  const pend = usePendingClasses(tr.tick);
  const tot = myTotals(dayStr());
  const { level, settings } = tr;
  const lvTitle = lvName(level, locale);
  const sore = lastSore();
  const wf = weekFatigue(tot);
  const fat = wf > 0 ? String(wf).replace('.', ',') : '';
  const vol = weekVol();
  const volBig = vol.cur >= 10000 ? (vol.cur / 1000).toFixed(1).replace('.', ',') : Math.round(vol.cur).toLocaleString(locale);
  const volPct = vol.prev > 0 ? Math.round(((vol.cur - vol.prev) / vol.prev) * 100) : null;
  const volSub = !vol.cur ? t('tw.noData') : volPct == null ? t('tw.volNew') : volPct > 0 ? t('tw.volUp', { p: volPct }) : volPct < 0 ? t('tw.volDown', { p: Math.abs(volPct) }) : t('tw.volSame');
  const fatSub = fatToday > 0 ? `${t('tw.today')}: ${fatToday}` : fat ? t('tw.perWeek') : t('tw.noData');
  const ago = (d) => {
    const n = Math.round((new Date(dayStr()) - new Date(d)) / 86400000);
    return n <= 0 ? t('tw.today') : n === 1 ? t('tw.yesterday') : t('tw.daysAgo', { n });
  };
  return (
    <section className="card cw-card tw-card" aria-label={t('wk.title')}>
      <div className="cw-head">
        <h2 className="cw-title">{t('wk.title')}</h2>
        <div className="cw-acts">
          <Link to="/training" className="cw-round" aria-label={t('wk.open')}><Icon name="chevron" size={20} /></Link>
        </div>
      </div>
      <Link to="/training" className="tw-main">
        <span className="tw-row">
          <b>{t('tw.days7')}</b>
          <span className="tw-lv">{level.emoji} {lvTitle}</span>
        </span>
      </Link>
      <div className="tw-pair">
        <button type="button" className="tw-mini" onClick={() => setSheet('a')}><b>{t('wk.activity')}</b>
          <span className="tw-mini-in"><Ring pct={(tot.min / settings.act_goal) * 100} label={tot.min} /><span className="muted small">{t('wk.of', { n: settings.act_goal })}</span></span></button>
        <button type="button" className="tw-mini" onClick={() => setSheet('a')}><b>{t('wk.steps')}</b>
          <span className="tw-mini-in"><Ring pct={(tot.steps / settings.steps_goal) * 100} label={tot.steps >= 1000 ? (tot.steps / 1000).toFixed(1).replace('.', ',') + 'к' : tot.steps} /><span className="muted small">{t('wk.stepsOf', { n: settings.steps_goal >= 1000 ? Math.round(settings.steps_goal / 1000) + 'к' : settings.steps_goal })}</span></span></button>
      </div>
      <div className="tw-pair">
        <button type="button" className="tw-mini" onClick={() => setSheet('f')}><b>{t('tw.fatigue')}</b>
          <span className="tw-mini-in tw-col"><span className="tw-num">{fat || '—'}<small> / 10</small></span><span className="muted small">{fatSub}</span></span></button>
        <Link to="/soreness" className="tw-mini"><b>{t('sore.title')}</b>
          <span className="tw-mini-in tw-col"><span className="tw-num">{sore ? sore.level : '—'}<small> / 10</small></span><span className="muted small">{sore ? ago(sore.day) : t('tw.noData')}</span></span></Link>
      </div>
      <div className="tw-pair">
        <div className="tw-mini"><b>{t('tw.vol')}</b>
          <span className="tw-mini-in tw-col"><span className="tw-num">{vol.cur ? volBig : '—'}<small> {vol.cur >= 10000 ? t('tw.tonnes') : t('tw.kg')}</small></span><span className="muted small">{volSub}</span></span></div>
      </div>
      {pend.map((c) => <ClassConfirm key={c.key} c={c} />)}
      <WorkoutSheet open={sheet === 'a'} onClose={() => setSheet('')} tab0="a" />
      {sheet === 'f' && <FatigueSheet onClose={() => setSheet('')} />}
    </section>
  );
}
