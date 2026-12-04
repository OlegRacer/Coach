import { useCallback, useEffect, useRef, useState } from 'react';
import TopBar from '../components/TopBar.jsx';
import PhotoCompare from '../components/PhotoCompare.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { addPhoto, listMine, localToServer, readSee, removeMine } from '../lib/body.js';

// Фото до / після (учень): додати у ракурсі, порівняти дві дати, видалити.
export default function BodyPhotos() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [photos, setPhotos] = useState([]);
  const [angle, setAngle] = useState('front');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [armed, setArmed] = useState('');
  const file = useRef(null);
  const load = useCallback(async () => {
    if (!user) return;
    try { setPhotos(await listMine(user)); setErr(''); } catch (e) { setErr((e && e.message) || t('body.photoErr')); }
  }, [user, t]);
  useEffect(() => { (async () => { if (user && readSee()) await localToServer(user); load(); })(); }, [load, user]);
  const onFile = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f || !user) return;
    setBusy(true); setErr('');
    try { await addPhoto(user, f, angle); await load(); } catch (x) { setErr((x && x.message) || t('body.photoErr')); }
    setBusy(false);
  };
  const del = async (p) => {
    if (armed !== p.id) { setArmed(p.id); setTimeout(() => setArmed((a) => (a === p.id ? '' : a)), 3000); return; }
    setArmed('');
    try { await removeMine(p); await load(); } catch (x) { setErr((x && x.message) || t('body.photoErr')); }
  };
  return (
    <main className="page wide bd-page">
      <TopBar title={t('body.photos')} />
      {err && <p className="err" role="alert">{err}</p>}
      <PhotoCompare photos={photos} onDelete={del} angle={angle} onAngle={setAngle} />
      {armed && <p className="muted small">{t('body.delPhotoSure')}</p>}
      <section className="card stack">
        <input ref={file} type="file" accept="image/*" hidden onChange={onFile} />
        <button type="button" className="btn-primary" disabled={busy} onClick={() => file.current && file.current.click()}>{busy ? t('body.uploading') : t('body.addPhoto') + ' · ' + t('body.a.' + angle)}</button>
        <span className="muted small">{readSee() ? t('body.photoHintOn') : t('body.photoHintOff')}</span>
      </section>
    </main>
  );
}
