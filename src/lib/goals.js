// Добові норми з анкети: вода (з розгоном) і калорії з БЖВ. Спільне для плиток і щоденника.
import { bmr, ownBody as bodyOf, complete, goalValue, macros, readCalGoal, calcTdee, activityId } from './calories.js';
import { dynKcal, readDyn } from './dyn.js';
import { calculateDailyWater } from './water.js';
import { readPlan, rampGoal } from './waterPlan.js';

export function waterTargetFor(details) {
  const body = bodyOf(details);
  const age = body.year ? new Date().getFullYear() - body.year : 30;
  const calc = calcTdee(details);
  let target = 2000;
  if (body.weight) {
    try {
      const r = calculateDailyWater({
        weightKg: body.weight,
        age,
        tdee: calc && calc.total > 0 ? Math.round(calc.total) : null,
        activity: calc && calc.k ? activityId(calc.k) : 'moderate'
      });
      target = Math.min(4000, Math.max(1500, r.plainWaterMl));
    } catch {
      target = 2000;
    }
  }
  return { target, age, ramp: rampGoal(target, readPlan(), age) };
}

// Норма дня з урахуванням динаміки (якщо ввімкнена): білок і жири сталі, вуглеводи рухаються з калоріями
export function dayPlan(details, day) {
  const body = bodyOf(details);
  if (!day || !readDyn() || !complete(body)) return null;
  const calc = calcTdee(details);
  if (!calc || calc.total <= 0) return null;
  const goal = readCalGoal();
  const base = bmr(body);
  const gv = goalValue(calc.total, base, goal);
  const d = dynKcal(gv, base, body.weight, day);
  const m0 = macros(gv, body.weight, goal, body.lbm);
  const p = m0.find((x) => x.id === 'protein').g;
  const f = m0.find((x) => x.id === 'fat').g;
  const c = Math.max(0, Math.round((d.kcal - p * 4 - f * 9) / 4));
  const tot = p * 4 + f * 9 + c * 4 || 1;
  const pp = Math.round((p * 400) / tot);
  const fp = Math.round((f * 900) / tot);
  return { ...d, gv, mac: [{ id: 'protein', g: p, pct: pp }, { id: 'fat', g: f, pct: fp }, { id: 'carbs', g: c, pct: Math.max(0, 100 - pp - fp) }] };
}

export function goalsFor(details, day) {
  const body = bodyOf(details);
  const w = waterTargetFor(details);
  const calc = calcTdee(details);
  const goal = readCalGoal();
  let kcal = 0;
  let mac = [];
  if (complete(body)) {
    const base = bmr(body);
    kcal = calc && calc.total > 0 ? goalValue(calc.total, base, goal) : goalValue(base, base, 'maintain');
    mac = macros(kcal, body.weight, goal, body.lbm);
    const dp = dayPlan(details, day);
    if (dp) {
      kcal = dp.kcal;
      mac = dp.mac;
    }
  }
  const g = (id) => (mac.find((m) => m.id === id) || { g: 0 }).g;
  return { water: w.ramp.goal, waterTarget: w.target, kcal, protein: g('protein'), fat: g('fat'), carbs: g('carbs'), ok: kcal > 0 };
}
