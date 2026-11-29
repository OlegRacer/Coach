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
export const complete = (b) => !!(b.gender && b.weight && b.height && b.year);

export function bmr(b) {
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
export function macros(kcal, weight, goal) {
  const p = Math.round(weight * (PROT_PER_KG[goal] || 1.6));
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
