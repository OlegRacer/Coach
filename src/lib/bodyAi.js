import { supabase } from './supabase.js';

// Оцінка обхватів і % жиру за фото спереду й збоку. Фото на сервері не зберігається.
// Ліміт: 3 оцінки на добу (рахує телефон; збій сервісу спробу не забирає).
export const BODY_AI_PER_DAY = 3;
const LOG = 'bodyai:log';
const readLog = () => {
  try { const a = JSON.parse(localStorage.getItem(LOG) || '[]'); return (Array.isArray(a) ? a : []).filter((x) => Date.now() - x < 864e5); } catch { return []; }
};
const writeLog = (a) => { try { localStorage.setItem(LOG, JSON.stringify(a)); } catch { /* ignore */ } };
export const bodyAiLeft = () => Math.max(0, BODY_AI_PER_DAY - readLog().length);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function estimateBody({ front, side, height, gender, weight, onWait }) {
  const log = readLog();
  if (log.length >= BODY_AI_PER_DAY) return { error: 'day_limit', retry_after: Math.ceil((log[0] + 864e5 - Date.now()) / 1000) };
  const stamp = Date.now();
  writeLog([...log, stamp]);
  let res = { error: 'failed' };
  for (let i = 0; i < 4; i += 1) {
    const { data, error } = await supabase.functions.invoke('ai-body', { body: { front, side, height, gender, weight } });
    if (error || !data) { res = { error: 'failed' }; break; }
    res = data;
    if (data.error !== 'busy' || i === 3) break;
    const wait = Math.min(30, Math.max(5, data.retry_after || 10));
    if (onWait) onWait(wait);
    await sleep(wait * 1000);
  }
  if (res && res.error && !['no_person', 'banned', 'no_access'].includes(res.error)) writeLog(readLog().filter((x) => x !== stamp));
  return res;
}
