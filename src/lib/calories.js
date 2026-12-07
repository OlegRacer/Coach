// Формула Міффліна — Сан Жеора: базовий обмін (ккал/день у спокої) і денна норма з коефіцієнтом активності.
export const LEVELS = [
  { id: 'sedentary', k: 1.2 },
  { id: 'light', k: 1.375 },
  { id: 'moderate', k: 1.55 },
  { id: 'high', k: 1.725 },
  { id: 'extra', k: 1.9 }
];

export function bodyOf(d) {
  const x = d || {};
  return {
    gender: x.gender === 'male' || x.gender === 'female' ? x.gender : '',
    weight: Number(x.weight_kg) || 0,
    height: Number(x.height_cm) || 0,
    year: Number(x.birth_year) || 0
  };
}
// Для власних розрахунків учня: якщо ввімкнено «за сухою масою» і є заміри — додаємо суху масу (кг)
export function ownBody(d) {
  const b = bodyOf(d);
  if (readLbm() && b.gender && b.height && b.weight) {
    const l = leanMass(b.gender, b.height, b.weight);
    if (l) b.lbm = l;
  }
  return b;
}
export const complete = (b) => !!(b.gender && b.weight && b.height && b.year);

export function bmr(b) {
  if (b.lbm) return 370 + 21.6 * b.lbm; // Кетч-Макардл: за сухою масою
  const age = new Date().getFullYear() - b.year;
  return 10 * b.weight + 6.25 * b.height - 5 * age + (b.gender === 'male' ? 5 : -161);
}
export const round10 = (n) => Math.round(n / 10) * 10;

// Мета в калоріях: коефіцієнт до денної норми (не пов'язана з анкетою)
export const CAL_GOALS = [
  { id: 'lose', k: 0.85 },
  { id: 'maintain', k: 1 },
  { id: 'gain', k: 1.1 }
];
export const readCalGoal = () => {
  try {
    const g = localStorage.getItem('cal-goal');
    return CAL_GOALS.some((x) => x.id === g) ? g : 'maintain';
  } catch {
    return 'maintain';
  }
};
// норма з урахуванням цілі; для схуднення не опускаємось нижче базового обміну
export const goalValue = (tdee, base, goal) => {
  const k = (CAL_GOALS.find((x) => x.id === goal) || CAL_GOALS[1]).k;
  const v = tdee * k;
  return round10(goal === 'lose' ? Math.max(v, base) : v);
};

// БЖВ на день: білки за вагою (залежно від цілі), жири ~28% калорій, решта — вуглеводи. Білки/вуглеводи 4 ккал/г, жири 9 ккал/г.
const PROT_PER_KG = { lose: 2.0, maintain: 1.6, gain: 1.8 };
const PROT_PER_LBM = { lose: 2.5, maintain: 2.0, gain: 2.25 };
export function macros(kcal, weight, goal, lbm) {
  const p = lbm ? Math.round(lbm * (PROT_PER_LBM[goal] || 2.0)) : Math.round(weight * (PROT_PER_KG[goal] || 1.6));
  const f = Math.round((kcal * 0.28) / 9);
  const c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4));
  const tot = p * 4 + f * 9 + c * 4 || 1;
  let pp = Math.round((p * 4 * 100) / tot);
  let fp = Math.round((f * 9 * 100) / tot);
  const cp = Math.max(0, 100 - pp - fp);
  return [
    { id: 'protein', g: p, pct: pp },
    { id: 'fat', g: f, pct: fp },
    { id: 'carbs', g: c, pct: cp }
  ];
}

// ---------- Норма з розбивкою: базовий обмін + побут + кроки + тренування (+ поправка за вагою) ----------
import { supabase } from './supabase.js';
import { dayStr, foodTotals, weights } from './diary.js';
import { addDays, getEntries, lastDays } from './workouts.js';
import { leanMass, readLbm } from './body.js';

export const DEFAULT_LIFE = [
  { id: 'sit', title: { uk: 'Сидяча, висока розумова робота', en: 'Sedentary, heavy mental work', 'zh-TW': '久坐、高腦力工作' }, hint: { uk: 'Більшість дня сидите, мало рухаєтесь', en: 'Mostly seated, little movement', 'zh-TW': '大部分時間坐著，活動少' }, k: 1.2 },
  { id: 'mix', title: { uk: 'Сидяча з рухом', en: 'Seated with some movement', 'zh-TW': '久坐但有走動' }, hint: { uk: 'Частину дня на ногах, офіс з ходьбою', en: 'Part of the day on your feet', 'zh-TW': '部分時間站立或走動' }, k: 1.3 },
  { id: 'stand', title: { uk: 'На ногах увесь день', en: 'On your feet all day', 'zh-TW': '整天站立' }, hint: { uk: 'Викладач, продавець, тренер', en: 'Teacher, shop assistant, trainer', 'zh-TW': '老師、店員、教練' }, k: 1.4 },
  { id: 'phys', title: { uk: 'Фізична робота', en: 'Physical work', 'zh-TW': '體力工作' }, hint: { uk: 'Будівництво, склад, догляд', en: 'Construction, warehouse, care work', 'zh-TW': '營建、倉儲、照護' }, k: 1.6 }
];
export const DEFAULT_CALSET = { step_kcal: 0.5, base_steps: 3000 };
const LIFE = 'cal:life';
const lsGet = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
export const readLife = () => {
  try {
    const c = JSON.parse(localStorage.getItem(LIFE));
    return { opts: c && c.opts && c.opts.length ? c.opts : DEFAULT_LIFE, set: { ...DEFAULT_CALSET, ...((c && c.set) || {}) }, ts: (c && c.ts) || 0 };
  } catch {
    return { opts: DEFAULT_LIFE, set: DEFAULT_CALSET, ts: 0 };
  }
};
// варіанти побуту й параметри: з бази не частіше разу на 12 годин
export async function refreshLife(force = false) {
  if (!force && Date.now() - readLife().ts < 12 * 3600e3) return;
  try {
    const [a, b] = await Promise.all([
      supabase.from('lifestyle_options').select('*').order('position').order('created_at'),
      supabase.from('calorie_settings').select('*').eq('id', 1).maybeSingle()
    ]);
    if (a.error) return;
    localStorage.setItem(LIFE, JSON.stringify({ ts: Date.now(), opts: a.data && a.data.length ? a.data.map((x) => ({ ...x, k: Number(x.k) })) : null, set: b.data || null }));
    window.dispatchEvent(new Event('cal-goal'));
  } catch { /* ignore */ }
}
export const readCalAdj = () => Number(lsGet('cal-adj')) || 0;
export const writeCalAdj = (n) => {
  try { localStorage.setItem('cal-adj', String(n)); } catch { /* ignore */ }
  window.dispatchEvent(new Event('cal-goal'));
  supabase.auth.updateUser({ data: { cal_adj: n } }).catch(() => {});
};
// відповідність коефіцієнта старим рівням (для розрахунку води)
export const activityId = (k) => (k < 1.25 ? 'sedentary' : k < 1.35 ? 'light' : k < 1.5 ? 'moderate' : 'high');

// Витрати на тренування (ккал): чисті (понад спокій) за MET: силові ≈3,5 за ~2,5 хв на підхід, активність 3 (помірна) / 6 (висока)
export const setsKcal = (n, weight) => (n * 3.5 * weight * 2.5) / 60;
export const actKcal = (min, int, weight) => ((int === 'h' ? 6 : 3) * weight * min) / 60;
export function trainKcalOfDay(day, weight) {
  let kcal = 0;
  getEntries(day).forEach((e) => {
    if (e.kind === 's') {
      const n = e.n != null ? Number(e.n) || 0 : (e.ex || []).reduce((c, x) => c + (x.sets || []).filter((y) => !y.w).length, 0);
      kcal += setsKcal(n, weight);
    } else if (e.kind === 'a') kcal += e.met != null ? (Number(e.met) * weight * (Number(e.min) || 0)) / 60 : actKcal(Number(e.min) || 0, e.int, weight);
  });
  return kcal;
}
export function trainKcalPerDay(weight, end = dayStr()) {
  return lastDays(7, end).reduce((s, d) => s + trainKcalOfDay(d, weight), 0) / 7;
}
// Кроки для норми: середнє за останні 3 ДНІ БЕЗ сьогодні (кроки вносять увечері, тож норма не стрибає протягом дня; сьогоднішні кроки
// враховуються з завтра). Мало записів за 3 дні — беремо те, що є; зовсім нема — тиждень до вчора; зовсім нічого — сьогоднішні.
export const STEP_WIN = 3;
const avgOf = (days) => {
  let sum = 0, n = 0;
  days.forEach((day) => {
    const k = getEntries(day).filter((e) => e.kind === 'k');
    if (k.length) { sum += Number(k[k.length - 1].n) || 0; n += 1; }
  });
  return { avg: n ? sum / n : 0, n };
};
export const dayAvgSteps = () => {
  const y = addDays(dayStr(), -1);
  const a = avgOf(lastDays(STEP_WIN, y));
  if (a.n) return a.avg;
  const w = avgOf(lastDays(7, y));
  if (w.n) return w.avg;
  return avgOf([dayStr()]).avg;
};
// Розрахунок норми підтримки: { base, home, steps, train, adj, total, k, opt, legacy }
export function calcTdee(details) {
  const body = ownBody(details);
  if (!complete(body)) return null;
  const base = bmr(body);
  const id = lsGet('cal-level') || (details && details.cal_level);
  const life = readLife();
  const opt = life.opts.find((o) => o.id === id);
  const leg = LEVELS.find((l) => l.id === id);
  const adj = readCalAdj();
  if (!opt && !leg) return { base, home: 0, steps: 0, train: 0, adj: 0, total: 0, k: 0, opt: null, legacy: false };
  if (!opt) return { base, home: base * (leg.k - 1), steps: 0, train: 0, adj, total: base * leg.k + adj, k: leg.k, opt: null, legacy: true };
  const home = base * (opt.k - 1);
  const steps = Math.max(0, dayAvgSteps() - life.set.base_steps) * body.weight * (Number(life.set.step_kcal) / 1000);
  const train = trainKcalPerDay(body.weight);
  return { base, home, steps, train, adj, total: base + home + steps + train + adj, k: opt.k, opt, legacy: false };
}

// Калібрування за вагою: фактична норма = середнє споживання − (зміна ваги в кг/добу × 7700). Потрібно ≥14 днів їжі й ≥2 зважувань з проміжком ≥14 днів.
export function calibrate(win = 21) {
  const end = dayStr();
  const days = lastDays(win, end);
  const intake = days.map((d) => foodTotals(d).kcal).filter((k) => k > 0);
  const from = days[0];
  const ws = weights().filter((w) => w.day >= from);
  const foodDays = intake.length;
  const span = ws.length >= 2 ? Math.round((new Date(ws[ws.length - 1].day) - new Date(ws[0].day)) / 86400000) : 0;
  if (foodDays < 14 || ws.length < 2 || span < 14) return { ready: false, foodDays, span };
  // нахил ваги (МНК), кг/добу
  const t0 = new Date(ws[0].day).getTime();
  const xs = ws.map((w) => (new Date(w.day).getTime() - t0) / 86400000);
  const ys = ws.map((w) => w.kg);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0) || 1;
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / den;
  const avg = intake.reduce((a, b) => a + b, 0) / intake.length;
  if (avg < 800) return { ready: false, foodDays, span };
  return { ready: true, foodDays, span, avg: Math.round(avg), delta: Math.round(slope * span * 10) / 10, actual: Math.round(avg - slope * 7700) };
}
