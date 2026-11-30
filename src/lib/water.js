// Розрахунок добової норми рідини та чистої питної води.

const ML_PER_KG = { sedentary: 30, light: 33, moderate: 35, active: 38, very_active: 40 };
// Рівні активності застосунку (calories.js) → ключі розрахунку
const ALIAS = { high: 'active', extra: 'very_active' };
// Множники TDEE → мл/кг (береться найближчий)
const TDEE_STEPS = [
  [1.2, 30],
  [1.375, 33],
  [1.55, 35],
  [1.725, 38],
  [1.9, 40]
];

const roundTo = (v, step) => Math.round(v / step) * step;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function mlPerKgOf(activity) {
  if (typeof activity === 'string') {
    const key = ALIAS[activity] || activity;
    return ML_PER_KG[key] || ML_PER_KG.moderate;
  }
  if (isNum(activity) && activity > 0) {
    let best = TDEE_STEPS[0];
    for (const s of TDEE_STEPS) if (Math.abs(s[0] - activity) < Math.abs(best[0] - activity)) best = s;
    return best[1];
  }
  return ML_PER_KG.moderate;
}

/**
 * Добова норма рідини і чистої питної води.
 * @param {Object} params
 * @param {number} params.weightKg вага, кг (> 0, обов'язково)
 * @param {number} params.age вік, років (обов'язково)
 * @param {number|null} [params.tdee=null] добова калорійність (Міффлін — Сан Жеор); 1 ккал ≈ 1 мл
 * @param {string|number} [params.activity='moderate'] 'sedentary'|'light'|'moderate'|'active'|'very_active'
 *   (також 'high'/'extra' з додатка) або множник TDEE 1.2…1.9
 * @param {number|null} [params.ambientTempC=null] температура повітря, °C
 * @param {number} [params.foodWaterRatio=0.2] частка рідини з їжі (0…0.9)
 * @returns {{totalMl:number, plainWaterMl:number, totalLiters:number, plainWaterLiters:number, weatherBonusMl:number}}
 * @throws {Error} якщо вага не задана або ≤ 0, або вік не є числом
 */
export function calculateDailyWater(params = {}) {
  const { weightKg, age, tdee = null, activity = 'moderate', ambientTempC = null, foodWaterRatio = 0.2 } = params || {};

  if (!isNum(weightKg) || weightKg <= 0) throw new Error('weightKg must be a positive number');
  if (!isNum(age) || age < 0) throw new Error('age must be a non-negative number');

  // 2–3. вага × мл/кг з віковою поправкою
  let perKg = mlPerKgOf(activity);
  if (age >= 65) perKg -= 3;
  else if (age >= 55) perKg -= 2;
  const weightBasedMl = weightKg * perKg;

  // 4. гібрид із калорійністю
  const baseMl = isNum(tdee) && tdee > 0 ? (weightBasedMl + tdee) / 2 : weightBasedMl;

  // 5. спека: +100 мл на градус понад 25 °C, масштабовано вагою (температура обмежена 50 °C)
  let weatherBonusMl = 0;
  if (isNum(ambientTempC) && ambientTempC > 25) {
    weatherBonusMl = (Math.min(ambientTempC, 50) - 25) * 100 * (weightKg / 70);
  }

  // 6. розділення
  const ratio = isNum(foodWaterRatio) ? Math.min(0.9, Math.max(0, foodWaterRatio)) : 0.2;
  const rawTotal = baseMl + weatherBonusMl;

  // 7. округлення до 50 мл
  const totalMl = roundTo(rawTotal, 50);
  const plainWaterMl = roundTo(rawTotal * (1 - ratio), 50);

  return {
    totalMl,
    plainWaterMl,
    totalLiters: Math.round((totalMl / 1000) * 100) / 100,
    plainWaterLiters: Math.round((plainWaterMl / 1000) * 100) / 100,
    weatherBonusMl: Math.round(weatherBonusMl)
  };
}

/* Приклади:
 * calculateDailyWater({ weightKg: 70, age: 30, tdee: 2400, activity: 'moderate' });
 *   → { totalMl: 2450, plainWaterMl: 1950, totalLiters: 2.45, plainWaterLiters: 1.95, weatherBonusMl: 0 }
 * calculateDailyWater({ weightKg: 70, age: 30, tdee: 2400, activity: 1.55, ambientTempC: 33 });
 *   → { totalMl: 3250, plainWaterMl: 2600, totalLiters: 3.25, plainWaterLiters: 2.6, weatherBonusMl: 800 }
 */
