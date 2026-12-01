// Добові норми з анкети: вода (з розгоном) і калорії з БЖВ. Спільне для плиток і щоденника.
import { LEVELS, bmr, bodyOf, complete, goalValue, macros, readCalGoal } from './calories.js';
import { calculateDailyWater } from './water.js';
import { readPlan, rampGoal } from './waterPlan.js';

const ls = (k) => {
  try {
    return localStorage.getItem(k) || '';
  } catch {
    return '';
  }
};

export function waterTargetFor(details) {
  const body = bodyOf(details);
  const age = body.year ? new Date().getFullYear() - body.year : 30;
  const lvId = (details && details.cal_level) || ls('cal-level');
  const lv = LEVELS.find((l) => l.id === lvId);
  let target = 2000;
  if (body.weight) {
    try {
      const r = calculateDailyWater({
        weightKg: body.weight,
        age,
        tdee: complete(body) && lv ? Math.round(bmr(body) * lv.k) : null,
        activity: lv ? lv.id : 'moderate'
      });
      target = Math.min(4000, Math.max(1500, r.plainWaterMl));
    } catch {
      target = 2000;
    }
  }
  return { target, age, ramp: rampGoal(target, readPlan(), age) };
}

export function goalsFor(details) {
  const body = bodyOf(details);
  const w = waterTargetFor(details);
  const lvId = (details && details.cal_level) || ls('cal-level');
  const lv = LEVELS.find((l) => l.id === lvId);
  const goal = readCalGoal();
  let kcal = 0;
  let mac = [];
  if (complete(body)) {
    const base = bmr(body);
    kcal = lv ? goalValue(base * lv.k, base, goal) : goalValue(base, base, 'maintain');
    mac = macros(kcal, body.weight, goal);
  }
  const g = (id) => (mac.find((m) => m.id === id) || { g: 0 }).g;
  return { water: w.ramp.goal, waterTarget: w.target, kcal, protein: g('protein'), fat: g('fat'), carbs: g('carbs'), ok: kcal > 0 };
}
