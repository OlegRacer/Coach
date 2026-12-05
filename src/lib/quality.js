// Якість їжі: клас переробки (1 ціла, 2 помірна, 3 ультра) і клітковина з кожної страви; оцінка дня 0–100.
// 50 балів — клітковина (норма ≈14 г на 1000 ккал з'їденого), 50 балів — переробка (ціла 1, помірна 0.5, ультра 0 від калорій).
export const FIB_PER_1000 = 14;
export const NV_IDS = [1, 2, 3];
export const NV_KEY = { 1: 'whole', 2: 'mid', 3: 'ultra' };

const hasFib = (e) => e.fib != null && e.fib !== '' && Number.isFinite(Number(e.fib));
const hasNv = (e) => e.nv === 1 || e.nv === 2 || e.nv === 3;

// foods — список страв дня [{kcal, fib?, nv?}]; null, якщо немає даних для оцінки
export function dayQuality(foods) {
  let kcal = 0, kNv = 0, kcalFib = 0, fib = 0;
  const k = { 1: 0, 2: 0, 3: 0 };
  (foods || []).forEach((e) => {
    const c = Number(e.kcal) || 0;
    kcal += c;
    if (hasNv(e)) { kNv += c; k[e.nv] += c; }
    if (hasFib(e)) { fib += Number(e.fib) || 0; kcalFib += c; }
  });
  if (kcal <= 0 || (kNv <= 0 && kcalFib <= 0 && fib <= 0)) return null;
  const norm = (FIB_PER_1000 * kcal) / 1000;
  const anyFib = (foods || []).some(hasFib);
  const fibScore = anyFib && norm > 0 ? 50 * Math.min(1, fib / norm) : null;
  const proc = kNv > 0 ? (k[1] + 0.5 * k[2]) / kNv : null;
  const procScore = proc != null ? 50 * proc : null;
  if (fibScore == null && procScore == null) return null;
  const score = Math.round(fibScore != null && procScore != null ? fibScore + procScore : (fibScore != null ? fibScore : procScore) * 2);
  const share = kNv > 0 ? { w: Math.round((k[1] / kNv) * 100), m: Math.round((k[2] / kNv) * 100), u: 0 } : null;
  if (share) share.u = Math.max(0, 100 - share.w - share.m);
  return {
    score, fib: Math.round(fib * 10) / 10, norm: Math.round(norm), share,
    fibPart: kcal > 0 ? kcalFib / kcal : 0, nvPart: kcal > 0 ? kNv / kcal : 0,
    incomplete: kNv / kcal < 0.7 || kcalFib / kcal < 0.7,
    lackFib: fibScore != null && fibScore < 35, tooUltra: !!share && share.u > 30
  };
}
export const levelOf = (s) => (s >= 80 ? 'top' : s >= 60 ? 'good' : s >= 40 ? 'mid' : 'low');

// Підсумок за кілька днів: dayFoods — масив списків страв (за днями, від давнього до нового)
export function weekQuality(dayFoods) {
  const q = dayFoods.map((f) => dayQuality(f));
  const have = q.filter(Boolean);
  const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0);
  return {
    days: q,
    score: avg(have.map((x) => x.score)),
    fib: avg(have.filter((x) => x.fibPart > 0).map((x) => x.fib)),
    ultra: avg(have.filter((x) => x.share).map((x) => x.share.u)),
    n: have.length
  };
}
