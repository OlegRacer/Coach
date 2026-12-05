import { useEffect, useState } from 'react';
import TopBar from '../components/TopBar.jsx';
import Icon from '../components/Icon.jsx';
import WeightSheet from '../components/WeightSheet.jsx';
import FoodSheet from '../components/FoodSheet.jsx';
import { QualityCard, QualityWeek } from '../components/QualityCard.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { goalsFor } from '../lib/goals.js';
import { useDynPlan } from '../lib/dyn.js';
import { bodyOf } from '../lib/calories.js';
import { supabase } from '../lib/supabase.js';
import { addDays } from '../lib/workouts.js';
import { NV_KEY } from '../lib/quality.js';
import { dayStr, ensureMonth, foodTotals, getDay, waterMl, weights, useDiaryTick } from '../lib/diary.js';

const pad = (n) => String(n).padStart(2, '0');

export function WeightChart({ data }) {
  if (data.length < 2) return null;
  const W = 300;
  const H = 90;
  const ks = data.map((x) => x.kg);
  const lo = Math.min(...ks) - 0.5;
  const hi = Math.max(...ks) + 0.5;
  const t0 = new Date(data[0].day).getTime();
  const t1 = new Date(data[data.length - 1].day).getTime() || t0 + 1;
  const px = (d) => 8 + ((new Date(d).getTime() - t0) / Math.max(1, t1 - t0)) * (W - 16);
  const py = (k) => H - 8 - ((k - lo) / (hi - lo)) * (H - 16);
  const pts = data.map((x) => `${px(x.day).toFixed(1)},${py(x.kg).toFixed(1)}`).join(' ');
  return (
    <svg className="wt-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="weight">
      <polyline points={pts} fill="none" stroke="var(--g-a, #bcdd8f)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {data.map((x) => <circle key={x.day} cx={px(x.day)} cy={py(x.kg)} r="3.5" fill="var(--g-a, #bcdd8f)" />)}
    </svg>
  );
}

// Щоденник: календар місяця (вода, калорії, вага), деталі дня з балансом БЖВ і графік ваги.
function CoachBadge() {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const [until, setUntil] = useState('');
  useEffect(() => {
    if (!user) return;
    supabase.from('coaching_access').select('expires_at').eq('student_id', user.id).maybeSingle().then(({ data }) => {
      if (data && new Date(data.expires_at) > new Date()) setUntil(data.expires_at);
    });
  }, [user]);
  if (!until) return null;
  return <div className="coach-badge">{t('coach.badge', { date: new Date(until).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) })}</div>;
}

export function DiaryBody() {
  const { t, locale } = useI18n();
  const { user, details } = useAuth();
  useDiaryTick();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [sel, setSel] = useState(dayStr());
  const [wOpen, setWOpen] = useState(false);
  const [fOpen, setFOpen] = useState(false);
  const [, setTk] = useState(0);
  useEffect(() => {
    const on = () => setTk((x) => x + 1);
    window.addEventListener('cal-goal', on);
    return () => window.removeEventListener('cal-goal', on);
  }, []);
  useDynPlan(bodyOf(details).weight);
  const goals = goalsFor(details, sel);
  useEffect(() => { ensureMonth(user, ym.y, ym.m); }, [user, ym]);

  const first = new Date(ym.y, ym.m, 1);
  const lead = (first.getDay() + 6) % 7;
  const total = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];
  const wts = weights();
  const wOf = (d) => wts.find((x) => x.day === d);
  const monthName = first.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  const wd = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: 'short' }));
  const shift = (d) => setYm(({ y, m }) => { const x = new Date(y, m + d, 1); return { y: x.getFullYear(), m: x.getMonth() }; });
  const today = dayStr();

  const ml = waterMl(sel);
  const ft = foodTotals(sel);
  const sd = getDay(sel);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(sel, i - 6));
  const selLabel = new Date(sel).toLocaleDateString(locale, { day: 'numeric', month: 'long' });
  const bar = (label, v, g, unit) => (
    <div className="fd-bal">
      <span>{label}</span>
      <b>{Math.round(v).toLocaleString(locale)}{g ? ` / ${Math.round(g).toLocaleString(locale)}` : ''} {unit}</b>
      {g > 0 && <i style={{ width: Math.min(100, (v / g) * 100) + '%' }} className={v > g * 1.1 ? 'over' : ''} />}
    </div>
  );

  return (
    <>
      <CoachBadge />
      <section className="card stack">
        <div className="dy-head">
          <button type="button" className="cw-round" aria-label="‹" onClick={() => shift(-1)}><Icon name="back" size={20} /></button>
          <h2 className="h2 dy-month">{monthName}</h2>
          <button type="button" className="cw-round" aria-label="›" onClick={() => shift(1)} disabled={ym.y === now.getFullYear() && ym.m === now.getMonth()}><Icon name="chevron" size={20} /></button>
        </div>
        <div className="dy-grid">
          {wd.map((x) => <span key={x} className="dy-wd">{x}</span>)}
          {cells.map((d, i) => {
            if (!d) return <span key={'e' + i} />;
            const key = `${ym.y}-${pad(ym.m + 1)}-${pad(d)}`;
            const w = waterMl(key);
            const k = foodTotals(key).kcal;
            const wp = goals.water ? Math.min(1, w / goals.water) : 0;
            const gk = goalsFor(details, key).kcal;
            const kp = gk ? Math.min(1, k / gk) : 0;
            return (
              <button type="button" key={key} className={'dy-day' + (key === sel ? ' sel' : '') + (key === today ? ' today' : '')} onClick={() => setSel(key)} disabled={key > today}>
                <b>{d}</b>
                <span className="dy-bars">
                  <i className="dy-w" style={{ height: 3 + wp * 13 + 'px', opacity: w ? 1 : 0.15 }} />
                  <i className="dy-k" style={{ height: 3 + kp * 13 + 'px', opacity: k ? 1 : 0.15 }} />
                  {wOf(key) && <i className="dy-m" />}
                </span>
              </button>
            );
          })}
        </div>
        <div className="dy-legend"><span><i className="dy-w" />{t('water.title')}</span><span><i className="dy-k" />{t('food.kcal')}</span><span><i className="dy-m" />{t('weight.title')}</span></div>
      </section>

      <section className="card stack">
        <h2 className="h2">{selLabel}</h2>
        <div className="fd-bals">
          {bar(t('water.title'), ml, goals.water, t('water.ml'))}
          {bar(t('food.kcal'), ft.kcal, goals.kcal, t('cw.unit'))}
          {bar(t('cal.macro.protein'), ft.p, goals.protein, t('cal.gram'))}
          {bar(t('cal.macro.fat'), ft.f, goals.fat, t('cal.gram'))}
          {bar(t('cal.macro.carbs'), ft.c, goals.carbs, t('cal.gram'))}
        </div>
        {wOf(sel) && <div className="dy-wline">{t('weight.title')}: <b>{wOf(sel).kg} {t('weight.kg')}</b></div>}
        {sd.f.length > 0 && (
          <div className="macro-food-list">
            {sd.f.map((e) => (
              <div className="macro-food-row" key={e.id}>
                <span className="macro-food-name">{e.name || t('food.meal')}{e.nv ? <span className={'fq-tag nv' + e.nv}>{t('fq.' + NV_KEY[e.nv])}</span> : null}<small className="muted">{e.p} / {e.f} / {e.c} {t('cal.gram')}{e.fib != null ? ` · ${e.fib} ${t('fq.fibShort')}` : ''}</small></span>
                <span className="macro-food-g"><b>{e.kcal} {t('cw.unit')}</b></span>
              </div>
            ))}
          </div>
        )}
        {sd.w.length === 0 && sd.f.length === 0 && !wOf(sel) && <p className="muted small">{t('diary.empty')}</p>}
        <button type="button" className="btn-ghost" onClick={() => setFOpen(true)}>{t('food.add')}</button>
        <p className="muted small">{t('diary.goalNote')}</p>
      </section>

      <QualityCard foods={sd.f} />
      <QualityWeek dayFoods={weekDays.map((k) => getDay(k).f)} labels={weekDays.map((k) => new Date(k + 'T12:00:00').toLocaleDateString(locale, { weekday: 'short' }))} />

      <section className="card stack">
        <div className="dy-head">
          <h2 className="h2">{t('weight.title')}</h2>
          <button type="button" className="btn-primary btn-small" onClick={() => setWOpen(true)}>{t('weight.enter')}</button>
        </div>
        {wts.length === 0 ? <p className="muted small">{t('weight.none')}</p> : (
          <>
            <WeightChart data={wts.slice(-26)} />
            <div className="dy-wline">{t('weight.last')}: <b>{wts[wts.length - 1].kg} {t('weight.kg')}</b>{wts.length > 1 ? <span className="muted"> ({(wts[wts.length - 1].kg - wts[wts.length - 2].kg > 0 ? '+' : '') + (Math.round((wts[wts.length - 1].kg - wts[wts.length - 2].kg) * 10) / 10)})</span> : null}</div>
          </>
        )}
      </section>
      <WeightSheet open={wOpen} onClose={() => setWOpen(false)} />
      <FoodSheet open={fOpen} day={sel} goals={goals} onClose={() => setFOpen(false)} />
    </>
  );
}

export default function Diary() {
  const { t } = useI18n();
  return (
    <main className="page diary-page">
      <TopBar title={t('diary.title')} />
      <DiaryBody />
    </main>
  );
}
