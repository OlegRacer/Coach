import { supabase } from './supabase.js';

const base = () => `${window.location.origin}${window.location.pathname}`;
export const shareUrl = (token) => `${base()}#/t/${token}`;

// Створює посилання зі знімком тренування й відкриває меню «Поділитися» телефона (LINE, WhatsApp, Telegram, Повідомлення…).
// Якщо меню нема (комп'ютер), копіює посилання. Повертає 'shared' | 'copied' | 'cancel' | 'error'.
export async function shareWorkout(title, workout, text) {
  const { data, error } = await supabase.rpc('create_workout_share', { p_title: title, p_workout: workout });
  if (error || !data) return 'error';
  const url = shareUrl(data);
  try {
    if (navigator.share) {
      await navigator.share({ title, text: `${text}\n${url}` });
      return 'shared';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'cancel';
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    window.prompt(title, url);
    return 'copied';
  }
}

export async function loadShare(token) {
  const { data, error } = await supabase.rpc('get_workout_share', { p_token: token });
  if (error) return { error: true };
  return { data: data || null };
}

// Посилання відкрили без входу: запам'ятовуємо й підхоплюємо після входу.
const PEND = 'wp:pending-share';
export const setPending = (token) => { try { localStorage.setItem(PEND, token); } catch { /* ignore */ } };
export const takePending = () => { try { const t = localStorage.getItem(PEND); if (t) localStorage.removeItem(PEND); return t || ''; } catch { return ''; } };
