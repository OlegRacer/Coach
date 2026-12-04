// Добові норми з анкети: вода (з розгоном) і калорії з БЖВ. Спільне для плиток і щоденника.
import { bmr, bodyOf, complete, goalValue, macros, readCalGoal, calcTdee, activityId } from './calories.js';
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

export function goalsFor(details) {
  const body = bodyOf(details);
  const w = waterTargetFor(details);
  const calc = calcTdee(details);
  const goal = readCalGoal();
  let kcal = 0;
  let mac = [];
  if (complete(body)) {
    const base = bmr(body);
    kcal = calc && calc.total > 0 ? goalValue(calc.total, base, goal) : goalValue(base, base, 'maintain');
    mac = macros(kcal, body.weight, goal);
  }
  const g = (id) => (mac.find((m) => m.id === id) || { g: 0 }).g;
  return { water: w.ramp.goal, waterTarget: w.target, kcal, protein: g('protein'), fat: g('fat'), carbs: g('carbs'), ok: kcal > 0 };
}
