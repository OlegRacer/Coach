// Права на функції (ШІ-їжа, ШІ-оцінка за фото, динамічна норма): видаються разом із пакетом, див. supabase-features.sql.
// Тримаємо в телефоні й оновлюємо раз на 10 хвилин і при поверненні в застосунок. Адмін має все. Без таблиці в базі (SQL ще не запущено) — усе відкрито.
import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { useAuth } from '../auth/index.jsx';

export const FEATURES = ['ai_food', 'ai_body', 'dyn'];
const KEY = 'feat:v1';
const EV = 'feat-change';
const TTL = 600e3;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
export const hasFeature = (id) => {
  if (id === 'dyn') return true; // динамічна норма доступна всім учням
  const c = read();
  if (!c) return false;
  if (c.all || c.admin) return true;
  const e = c.map && c.map[id];
  return !!e && e > Date.now();
};
let inflight = null;
export function refreshFeatures(user, isAdmin, force = false) {
  if (!user) return Promise.resolve();
  const c = read();
  if (!force && c && c.uid === user.id && c.admin === !!isAdmin && Date.now() - (c.at || 0) < TTL) return Promise.resolve();
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      if (isAdmin) { localStorage.setItem(KEY, JSON.stringify({ uid: user.id, admin: true, at: Date.now() })); return; }
      const { data, error } = await supabase.from('feature_access').select('feature, expires_at').eq('student_id', user.id);
      if (error) {
        // таблиці ще нема — система прав не встановлена, усе відкрито; інша помилка — лишаємо кеш
        if (error.code === '42P01' || error.code === 'PGRST205') localStorage.setItem(KEY, JSON.stringify({ uid: user.id, all: true, at: Date.now() }));
        return;
      }
      const map = {};
      (data || []).forEach((r) => { map[r.feature] = new Date(r.expires_at).getTime(); });
      localStorage.setItem(KEY, JSON.stringify({ uid: user.id, map, at: Date.now() }));
    } catch { /* ignore */ } finally {
      inflight = null;
      window.dispatchEvent(new Event(EV));
    }
  })();
  return inflight;
}
export function useFeature(id) {
  const { user, isAdmin } = useAuth();
  const [, set] = useState(0);
  useEffect(() => {
    const on = () => set((x) => x + 1);
    const vis = () => { if (document.visibilityState === 'visible') refreshFeatures(user, isAdmin); };
    window.addEventListener(EV, on);
    document.addEventListener('visibilitychange', vis);
    refreshFeatures(user, isAdmin);
    return () => { window.removeEventListener(EV, on); document.removeEventListener('visibilitychange', vis); };
  }, [user, isAdmin]);
  return !!isAdmin || hasFeature(id);
}
