// Динамічна норма калорій: тижневе середнє лишається, калорії перерозподіляються між днями.
// День тренування (за розкладом, потім за фактом) — більше, день відпочинку — менше; розмах до ±20%; білок і жири сталі, рухаються вуглеводи.
import { useEffect, useMemo, useState } from 'react';
import { dayStr } from './diary.js';
import { iso, slotsOn, useSchedule } from './schedule.js';
import { actKcal, setsKcal, trainKcalOfDay } from './calories.js';
import { credited, skipped } from './workouts.js';
import { supabase } from './supabase.js';
import { hasFeature } from './features.js';

const PLAN = 'cal:plan';
let plan = (() => {
  try {
    const c = JSON.parse(localStorage.getItem(PLAN));
    return c && c.day === dayStr() ? c.map : {};
  } catch {
    return {};
  }
})();
export const readDyn = () => {
  try { return localStorage.getItem('cal-dyn') === '1' && hasFeature('dyn'); } catch { return false; }
};
export const writeDyn = (on) => {
  try { localStorage.setItem('cal-dyn', on ? '1' : '0'); } catch { /* ignore */ }
  window.dispatchEvent(new Event('cal-goal'));
  supabase.auth.updateUser({ data: { cal_dyn: on ? 1 : 0 } }).catch(() => {});
};
const toMin = (s) => { const [h, m] = String(s).split(':'); return (parseInt(h, 10) || 0) * 60 + (parseInt(m, 10) || 0); };

// Заплановані витрати (ккал) за днями на два тижні вперед: заняття з розкладу, ще не зараховані й не пропущені
export function useDynPlan(weight) {
  const { mine, classes } = useSchedule();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const on = () => setTick((x) => x + 1);
    window.addEventListener('work-change', on);
    return () => window.removeEventListener('work-change', on);
  }, []);
  const map = useMemo(() => {
    const out = {};
    if (!weight) return out;
    const now = new Date();
    for (let i = 0; i < 14; i += 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      slotsOn(mine.filter((x) => !x.challenge), d).forEach((s) => {
        const cls = s.class_id ? classes.find((c) => c.id === s.class_id) : null;
        const type = s.personal ? s.wtype : cls && cls.kind;
        if (type !== 'strength' && type !== 'activity') return;
        const key = `${s.id}@${iso(d)}`;
        if (credited(iso(d), key) || skipped(key)) return;
        const dur = s.duration_min || 60;
        const k = type === 'strength' ? setsKcal((cls && cls.sets) || 12, weight) : actKcal(dur, (cls && cls.intensity) || 'm', weight);
        out[iso(d)] = (out[iso(d)] || 0) + k;
      });
    }
    return out;
  }, [mine, classes, weight, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (JSON.stringify(map) === JSON.stringify(plan)) return;
    plan = map;
    try { localStorage.setItem(PLAN, JSON.stringify({ day: dayStr(), map })); } catch { /* ignore */ }
    window.dispatchEvent(new Event('cal-goal'));
  }, [map]);
  return map;
}

const addD = (day, n) => {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return dayStr(d);
};
// витрати дня: за фактом; сьогодні й далі додається ще не зараховане за розкладом
export const dayKcal = (day, weight) => trainKcalOfDay(day, weight) + (day >= dayStr() ? plan[day] || 0 : 0);
export function weekDays(day) {
  const d = new Date(day + 'T12:00:00');
  const mon = addD(day, -((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addD(mon, i));
}
// Норма дня: gv — тижнева середня норма (з метою); повертає { kcal, delta, kind, planned }
export function dynKcal(gv, base, weight, day) {
  const days = weekDays(day);
  const e = days.map((x) => dayKcal(x, weight));
  const avg = e.reduce((a, b) => a + b, 0) / 7;
  const raw = gv + (dayKcal(day, weight) - avg);
  const lo = Math.max(gv * 0.8, Math.min(base, gv));
  const kcal = Math.round(Math.min(gv * 1.2, Math.max(lo, raw)) / 10) * 10;
  const delta = kcal - gv;
  return { kcal, delta, kind: delta >= 40 ? 'train' : delta <= -40 ? 'rest' : 'flat', planned: day >= dayStr() && (plan[day] || 0) > 0 };
}
