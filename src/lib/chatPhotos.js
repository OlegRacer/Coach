// Фото в чаті: стискаємо на телефоні, на сервері лежать лише до доставки, потім живуть на пристроях (IndexedDB).
import { useEffect, useState } from 'react';
import { supabase } from './supabase.js';

const BUCKET = 'chat-photos';
const DB = 'chat-photos';
const STORE = 'p';

const openDb = () => new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
export async function putPhoto(id, blob) {
  try {
    const db = await openDb();
    await new Promise((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(blob, id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    return true;
  } catch { return false; }
}
export async function getPhoto(id) {
  try {
    const db = await openDb();
    return await new Promise((res) => { const q = db.transaction(STORE).objectStore(STORE).get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); });
  } catch { return null; }
}

// Стиснення до ~1280 px, JPEG
export async function shrinkPhoto(file, max = 1280, quality = 0.82) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {
    bmp = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); });
  }
  const w = bmp.width || bmp.naturalWidth; const h = bmp.height || bmp.naturalHeight;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/jpeg', quality));
}

export const photoPath = (studentId, msgId) => `${studentId}/${msgId}.jpg`;
export async function uploadPhoto(path, blob) {
  return supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
}
export const removePhotos = (paths) => (paths.length ? supabase.storage.from(BUCKET).remove(paths) : Promise.resolve());

// Фото повідомлення: з пристрою; якщо його там нема й воно ще на сервері, одержувач завантажує, зберігає і видаляє із сервера.
// state: 'loading' | 'ok' | 'gone'
export function useMsgPhoto(m, myId) {
  const [st, setSt] = useState({ url: '', state: 'loading' });
  useEffect(() => {
    if (!m || !m.has_photo) return undefined;
    let dead = false;
    let obj = '';
    const show = (blob) => { obj = URL.createObjectURL(blob); if (!dead) setSt({ url: obj, state: 'ok' }); };
    (async () => {
      const local = await getPhoto(m.id);
      if (local) return show(local);
      if (!m.photo_path) return !dead && setSt({ url: '', state: 'gone' });
      const dl = await supabase.storage.from(BUCKET).download(m.photo_path);
      if (dl.error || !dl.data) return !dead && setSt({ url: '', state: 'gone' });
      show(dl.data);
      if (m.sender_id !== myId) {
        // отримувач: зберігаємо на пристрої й лише тоді прибираємо із сервера
        if (await putPhoto(m.id, dl.data)) {
          const rm = await removePhotos([m.photo_path]);
          if (!rm.error) { await supabase.rpc('chat_photo_done', { p_id: m.id }); window.dispatchEvent(new Event('chat:read')); }
        }
      }
    })();
    return () => { dead = true; if (obj) URL.revokeObjectURL(obj); };
  }, [m && m.id, m && m.photo_path, m && m.has_photo, myId]); // eslint-disable-line react-hooks/exhaustive-deps
  return st;
}
