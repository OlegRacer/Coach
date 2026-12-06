import { supabase } from './supabase.js';

// Стискаємо фото до ~1024 px JPEG (≈100–200 КБ), щоб запит був легкий.
export async function shrinkPhoto(file, max = 1024) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/jpeg', 0.72);
  return url.slice(url.indexOf(',') + 1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Розпізнавання їжі. Якщо сервер «зайнятий» (черга до Gemini), телефон сам повторює до 3 разів.
// Повертає { ok:true, name, kcal, protein, fat, carbs } або { error } (day_limit | no_food | not_configured | busy | failed | ...)
// Ліміт: 10 розпізнавань на годину (ковзне вікно). Рахується лише в телефоні, база не чіпається.
export const AI_PER_HOUR = 10;
const LOG = 'ai:log';
const readLog = () => {
  try {
    const a = JSON.parse(localStorage.getItem(LOG) || '[]');
    return (Array.isArray(a) ? a : []).filter((x) => Date.now() - x < 3600e3);
  } catch {
    return [];
  }
};
const writeLog = (a) => {
  try { localStorage.setItem(LOG, JSON.stringify(a)); } catch { /* ignore */ }
};

export async function analyzeFood({ text, image, lang, ctx, onWait }) {
  const log = readLog();
  if (log.length >= AI_PER_HOUR) return { error: 'hour_limit', limit: AI_PER_HOUR, retry_after: Math.ceil((log[0] + 3600e3 - Date.now()) / 1000) };
  const stamp = Date.now();
  writeLog([...log, stamp]);
  const res = await run({ text, image, lang, ctx, onWait });
  // збій сервісу — спробу не рахуємо
  if (res && res.error && !['no_food', 'banned', 'hour_limit', 'no_access'].includes(res.error)) writeLog(readLog().filter((x) => x !== stamp));
  return res;
}

async function run({ text, image, lang, ctx, onWait }) {
  for (let i = 0; i < 4; i += 1) {
    const { data, error } = await supabase.functions.invoke('ai-food', { body: { text, image, mime: 'image/jpeg', lang, ctx } });
    if (error || !data) return { error: 'failed' };
    if (data.error !== 'busy') return data;
    if (i === 3) return data;
    const wait = Math.min(30, Math.max(5, data.retry_after || 10));
    if (onWait) onWait(wait);
    await sleep(wait * 1000);
  }
  return { error: 'busy' };
}
