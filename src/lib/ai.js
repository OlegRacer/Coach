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
export async function analyzeFood({ text, image, lang, onWait }) {
  for (let i = 0; i < 4; i += 1) {
    const { data, error } = await supabase.functions.invoke('ai-food', { body: { text, image, mime: 'image/jpeg', lang } });
    if (error || !data) return { error: 'failed' };
    if (data.error !== 'busy') return data;
    if (i === 3) return data;
    const wait = Math.min(30, Math.max(5, data.retry_after || 10));
    if (onWait) onWait(wait);
    await sleep(wait * 1000);
  }
  return { error: 'busy' };
}
