// Заміри тіла: обхвати, оцінка % жиру (формула US Navy), суха маса. Локально першими, на сервер — одразу при збереженні (рідкісні записи).
import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { dayStr, lastWeight, uid } from './diary.js';

const KEY = 'body:v1';
const EV = 'body-change';
export const FIELDS = ['neck', 'waist', 'hip', 'chest', 'shoulders', 'arm', 'thigh', 'calf'];
export const MAIN = ['neck', 'waist', 'hip'];
export const EXTRA = ['chest', 'shoulders', 'arm', 'thigh', 'calf'];

let cache = null;
const load = () => {
  if (cache) return cache;
  let c = null;
  try { c = JSON.parse(localStorage.getItem(KEY)); } catch { c = null; }
  cache = c && Array.isArray(c.list) ? c : { list: [], pulled: '' };
  return cache;
};
const persist = () => {
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EV));
};
export const measures = () => load().list.slice().sort((a, b) => (a.day < b.day ? -1 : 1));
export const lastMeasure = () => { const l = measures(); return l.length ? l[l.length - 1] : null; };
export const daysSinceMeasure = () => {
  const m = lastMeasure();
  return m ? Math.round((new Date(dayStr()) - new Date(m.day)) / 86400000) : Infinity;
};

// % жиру за формулою US Navy (см). Для жінок потрібні й стегна. Результат — оцінка (±3–4%).
export function bodyFat(v, gender, height) {
  const neck = Number(v && v.neck), waist = Number(v && v.waist), hip = Number(v && v.hip), h = Number(height);
  if (!neck || !waist || !h) return null;
  let bf;
  if (gender === 'female') {
    if (!hip || waist + hip - neck <= 0) return null;
    bf = 495 / (1.29579 - 0.35004 * Math.log10(waist + hip - neck) + 0.221 * Math.log10(h)) - 450;
  } else {
    if (waist - neck <= 0) return null;
    bf = 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(h)) - 450;
  }
  if (!Number.isFinite(bf)) return null;
  return Math.round(Math.min(60, Math.max(3, bf)) * 10) / 10;
}
// Жирова й суха маса (кг) для заміру; вага — найближча за часом із записаних, інакше з анкети
export function compose(v, gender, height, weight) {
  let bf = bodyFat(v, gender, height);
  if (bf == null && v && v.bfAi > 0) bf = v.bfAi; // замір за фото: % жиру від ШІ
  if (bf == null || !weight) return null;
  const fat = Math.round(weight * bf) / 100;
  return { bf, fat, lean: Math.round((weight - fat) * 10) / 10, weight };
}
export const weightFor = (fallback) => { const w = lastWeight(); return w ? w.kg : Number(fallback) || 0; };

// Остання суха маса для калорій (якщо увімкнено); null — немає даних
export const readLbm = () => { try { return localStorage.getItem('cal-lbm') === '1'; } catch { return false; } };
export const writeLbm = (on) => {
  try { localStorage.setItem('cal-lbm', on ? '1' : '0'); } catch { /* ignore */ }
  window.dispatchEvent(new Event('cal-goal'));
  supabase.auth.updateUser({ data: { cal_lbm: on ? 1 : 0 } }).catch(() => {});
};
export function leanMass(gender, height, fallbackWeight) {
  const m = lastMeasure();
  if (!m) return null;
  const c = compose(m.v, gender, height, weightFor(fallbackWeight));
  return c ? c.lean : null;
}

// ---------- запис ----------
export function addMeasure(user, vals, day = dayStr(), ai = null) {
  const c = load();
  const v = {};
  FIELDS.forEach((k) => { const n = Number(vals[k]); if (n > 0) v[k] = Math.round(n * 10) / 10; });
  const old = c.list.find((x) => x.day === day);
  if (ai) {
    v.ai = 1;
    if (ai.bf > 0) v.bfAi = ai.bf;
    if (old && !old.v.ai) { Object.keys(old.v).forEach((k) => { v[k] = old.v[k]; }); delete v.ai; delete v.bfAi; } // ручний замір за день важливіший
  }
  c.list = c.list.filter((x) => x.day !== day);
  c.list.push({ id: uid(), day, v, d: 1 });
  persist();
  return pushBody(user);
}
export function removeMeasure(user, day) {
  const c = load();
  c.list = c.list.filter((x) => x.day !== day);
  persist();
  if (user) supabase.from('body_log').delete().eq('user_id', user.id).eq('day', day).then(() => {}, () => {});
}
let pushing = false;
export async function pushBody(user) {
  const c = load();
  if (!user || pushing) return false;
  const dirty = c.list.filter((x) => x.d);
  if (!dirty.length) return true;
  pushing = true;
  try {
    const { error } = await supabase.from('body_log').upsert(dirty.map((x) => ({ user_id: user.id, day: x.day, vals: x.v, updated_at: new Date().toISOString() })));
    if (error) return false;
    dirty.forEach((s) => { const x = c.list.find((y) => y.day === s.day); if (x && JSON.stringify(x.v) === JSON.stringify(s.v)) x.d = 0; });
    persist();
    return true;
  } catch { return false; } finally { pushing = false; }
}
// Підтягнути з сервера (нова оселя, інший пристрій); незбережене локальне не втрачається. Не частіше разу на добу.
export async function pullBody(user, force = false) {
  const c = load();
  if (!user) return;
  if (!force && c.pulled === dayStr()) { pushBody(user); return; }
  const { data, error } = await supabase.from('body_log').select('day,vals').eq('user_id', user.id);
  if (error) return;
  (data || []).forEach((r) => {
    const i = c.list.findIndex((x) => x.day === r.day);
    if (i < 0) c.list.push({ id: uid(), day: r.day, v: r.vals || {}, d: 0 });
    else if (!c.list[i].d) c.list[i].v = r.vals || {};
  });
  c.pulled = dayStr();
  persist();
  pushBody(user);
}

export function useBody() {
  const [n, set] = useState(0);
  useEffect(() => {
    const on = () => set((x) => x + 1);
    window.addEventListener(EV, on);
    return () => window.removeEventListener(EV, on);
  }, []);
  return n;
}

// ---------- налаштування: чи бачить тренер, нагадування ----------
const SEE = 'body:see';
const REM = 'body:rem';
export const readSee = () => { try { return localStorage.getItem(SEE) !== '0'; } catch { return true; } };
export const readRem = () => { try { return localStorage.getItem(REM) !== '0'; } catch { return true; } };
export async function writeSee(user, on) {
  try { localStorage.setItem(SEE, on ? '1' : '0'); } catch { /* ignore */ }
  if (user) await supabase.from('body_settings').upsert({ user_id: user.id, coach_see: on, updated_at: new Date().toISOString() });
}
export const writeRem = (on) => { try { localStorage.setItem(REM, on ? '1' : '0'); } catch { /* ignore */ } window.dispatchEvent(new Event(EV)); };
export async function pullSee(user) {
  if (!user) return;
  const { data } = await supabase.from('body_settings').select('coach_see').eq('user_id', user.id).maybeSingle();
  if (data) { try { localStorage.setItem(SEE, data.coach_see ? '1' : '0'); } catch { /* ignore */ } window.dispatchEvent(new Event(EV)); }
}

// ---------- фото до / після (сховище body, приватне) ----------
export const ANGLES = ['front', 'side', 'back'];
export async function prepPhoto(file, max = 1280) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.82));
    if (!blob) throw new Error('encode');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}
async function putServer(user, blob, id, angle, day) {
  const path = `${user.id}/${id}.jpg`;
  const up = await supabase.storage.from('body').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: true });
  if (up.error) throw up.error;
  const { error } = await supabase.from('body_photos').upsert({ id, user_id: user.id, day, angle, path });
  if (error) { supabase.storage.from('body').remove([path]).catch(() => {}); throw error; }
}

// ---- локальне сховище фото (IndexedDB): сюди йдуть фото, поки учень не дозволив тренеру їх бачити ----
const idb = () => new Promise((res, rej) => {
  const r = indexedDB.open('body-photos', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'id' });
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const tx = async (mode, fn) => {
  const db = await idb();
  return new Promise((res, rej) => {
    const t = db.transaction('p', mode);
    const out = fn(t.objectStore('p'));
    t.oncomplete = () => res(out && out.result !== undefined ? out.result : undefined);
    t.onerror = () => rej(t.error);
  });
};
const localAll = () => tx('readonly', (st) => st.getAll()).then((x) => x || []);
const localPut = (rec) => tx('readwrite', (st) => st.put(rec));
const localDel = (id) => tx('readwrite', (st) => st.delete(id));

// Додати фото: на сервер лише якщо тренеру дозволено бачити; інакше тільки на цьому пристрої
export async function addPhoto(user, file, angle, day = dayStr()) {
  const blob = await prepPhoto(file);
  const id = uid();
  if (readSee()) await putServer(user, blob, id, angle, day);
  else await localPut({ id, day, angle, blob });
  return id;
}
// Усі фото учня: з сервера (якщо дозволено) і локальні
export async function listMine(user) {
  let server = [];
  if (readSee()) server = await listPhotos(user.id);
  let local = [];
  try { local = await localAll(); } catch { local = []; }
  const loc = local.map((r) => ({ id: r.id, day: r.day, angle: r.angle, url: URL.createObjectURL(r.blob), local: true }));
  return [...server, ...loc].sort((a, b) => (a.day < b.day ? -1 : 1));
}
export async function removeMine(p) {
  if (p.local) await localDel(p.id);
  else await removePhoto(p);
}
// Дозвіл дали: локальні фото вантажимо на сервер і прибираємо з пристрою
export async function localToServer(user) {
  let local = [];
  try { local = await localAll(); } catch { return; }
  for (const r of local) {
    try { await putServer(user, r.blob, r.id, r.angle, r.day); await localDel(r.id); } catch { /* повторимо наступного разу */ }
  }
}
// Дозвіл забрали: фото з сервера переносимо на пристрій і видаляємо з сервера
export async function serverToLocal(user) {
  let rows = [];
  try { rows = await listPhotos(user.id); } catch { return; }
  for (const r of rows) {
    try {
      if (!r.url) continue;
      const blob = await (await fetch(r.url)).blob();
      await localPut({ id: r.id, day: r.day, angle: r.angle, blob });
      await removePhoto(r);
    } catch { /* лишається на сервері, спробуємо ще */ }
  }
}
export async function removePhoto(p) {
  await supabase.storage.from('body').remove([p.path]);
  await supabase.from('body_photos').delete().eq('id', p.id);
}
// список фото з тимчасовими посиланнями (для учня чи для тренера)
export async function listPhotos(userId) {
  const { data, error } = await supabase.from('body_photos').select('id,day,angle,path').eq('user_id', userId).order('day', { ascending: true });
  if (error) throw error;
  const rows = data || [];
  if (!rows.length) return [];
  const sg = await supabase.storage.from('body').createSignedUrls(rows.map((r) => r.path), 3600);
  const m = {};
  (sg.data || []).forEach((s) => { if (s.signedUrl) m[s.path] = s.signedUrl; });
  return rows.map((r) => ({ ...r, url: m[r.path] || '' }));
}
