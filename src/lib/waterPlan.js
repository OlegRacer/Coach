// Розгін по воді: людина вказує, скільки п'є зараз, і норма щотижня зростає до цілі.
// Крок: +250 мл/тиждень (від 60 років +150). Дані плану: localStorage + user_metadata.water_plan.
export const PLAN_KEY = 'water-plan';
export const START_CHOICES = [500, 750, 1000, 1250, 1500, 1750, 2000, 2500];

// Напої: коефіцієнт гідратації (мінус = відбавляє воду)
export const DRINKS = [
  { id: 'water', k: 1, icon: 'ti-droplet' },
  { id: 'tea', k: 0.9 },
  { id: 'coffee', k: 0.8 },
  { id: 'juice', k: 0.85 },
  { id: 'milk', k: 0.9 },
  { id: 'soda', k: 0.8 },
  { id: 'isotonic', k: 1 },
  { id: 'beer', k: -1 },
  { id: 'wine', k: -1 }
];

export const dayStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function readPlan() {
  try {
    const p = JSON.parse(localStorage.getItem(PLAN_KEY));
    return p && Number.isFinite(p.start) && /^\d{4}-\d{2}-\d{2}$/.test(p.from) ? p : null;
  } catch {
    return null;
  }
}
export function writePlan(p) {
  try {
    if (p) localStorage.setItem(PLAN_KEY, JSON.stringify(p));
    else localStorage.removeItem(PLAN_KEY);
  } catch {
    /* ignore */
  }
}

// → { goal, step, weeksLeft, active }
export function rampGoal(target, plan, age) {
  const step = age >= 60 ? 150 : 250;
  if (!plan || plan.off || !(plan.start < target)) return { goal: target, step, weeksLeft: 0, active: false };
  const days = Math.max(0, Math.round((new Date(dayStr()) - new Date(plan.from)) / 86400000));
  const g = Math.min(target, Math.round((plan.start + (days * step) / 7) / 50) * 50);
  if (g >= target) return { goal: target, step, weeksLeft: 0, active: false };
  return { goal: g, step, weeksLeft: Math.ceil((target - g) / step), active: true };
}
