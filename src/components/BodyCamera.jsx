import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n/index.jsx';
import useScrollLock from '../lib/useScrollLock.js';

const FRONT = 'M125 6c-18 0-28 14-28 34s10 34 28 34 28-14 28-34S143 6 125 6z M96 84c-26 4-46 12-52 40l-18 150c-2 12 14 14 18 3l22-110 6 14-4 170 14 138c1 12 18 12 18 0l14-120 14 120c1 12 18 12 18 0l14-138-4-170 6-14 22 110c4 11 20 9 18-3l-18-150c-6-28-26-36-52-40z';
const SIDE = 'M125 6c-18 0-28 14-28 32s10 32 28 32 28-14 28-32S143 6 125 6z M108 80c-14 6-18 20-18 44l2 150-6 150c-1 12 16 14 20 2l12-120 12 120c1 12 20 10 20-2l-6-150 4-150c0-24-4-38-18-44z';

// Камера з контуром тіла і таймером 5 с (телефон ставиться на опору). Повертає { b64, url } — JPEG ≤1024 px.
// Без доступу до камери — вибір/знімок через системну камеру.
export default function BodyCamera({ open, angle, onShot, onClose }) {
  const { t } = useI18n();
  useScrollLock(open);
  const video = useRef(null);
  const stream = useRef(null);
  const file = useRef(null);
  const [facing, setFacing] = useState('user');
  const [left, setLeft] = useState(0);
  const [fail, setFail] = useState(false);

  const stop = useCallback(() => { if (stream.current) { stream.current.getTracks().forEach((x) => x.stop()); stream.current = null; } }, []);
  useEffect(() => {
    if (!open) { stop(); return undefined; }
    let off = false;
    setFail(false);
    (async () => {
      try {
        stop();
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 1920 } }, audio: false });
        if (off) { s.getTracks().forEach((x) => x.stop()); return; }
        stream.current = s;
        if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}); }
      } catch { if (!off) setFail(true); }
    })();
    return () => { off = true; stop(); };
  }, [open, facing, stop]);
  useEffect(() => {
    if (left <= 0) return undefined;
    const id = setTimeout(() => {
      if (left === 1) shoot();
      setLeft((x) => x - 1);
    }, 1000);
    return () => clearTimeout(id);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const out = (src, w, h) => {
    const k = Math.min(1, 1024 / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', 0.8);
    stop();
    onShot({ b64: url.slice(url.indexOf(',') + 1), url });
  };
  function shoot() {
    const v = video.current;
    if (v && v.videoWidth) out(v, v.videoWidth, v.videoHeight);
  }
  const onFile = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const bmp = await createImageBitmap(f);
    out(bmp, bmp.width, bmp.height);
  };
  if (!open) return null;
  return createPortal(
    <div className="bc-root" role="dialog" aria-modal="true" aria-label={t('body.ai.camera')}>
      {fail ? (
        <div className="bc-fail">
          <p>{t('body.ai.noCam')}</p>
          <input ref={file} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
          <button type="button" className="btn-primary" onClick={() => file.current && file.current.click()}>{t('body.ai.sys')}</button>
        </div>
      ) : (
        <>
          <video ref={video} className={'bc-video' + (facing === 'user' ? ' mir' : '')} playsInline muted />
          <svg className="bc-sil" viewBox="0 0 250 560" aria-hidden="true">
            <path d={angle === 'side' ? SIDE : FRONT} fill="none" stroke="#bfe08f" strokeWidth="3" strokeDasharray="9 7" strokeLinejoin="round" />
            <line x1="30" y1="548" x2="220" y2="548" stroke="#bfe08f" strokeWidth="4" strokeLinecap="round" />
          </svg>
          <div className="bc-tip">{t('body.ai.tip')}</div>
          {left > 0 && <div className="bc-count" aria-live="assertive">{left}</div>}
          <div className="bc-bar">
            <button type="button" className="bc-btn" onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')} aria-label={t('body.ai.flip')}>⟲</button>
            <button type="button" className="bc-shut" onClick={() => setLeft(left > 0 ? 0 : 5)} aria-label={t('body.ai.shoot')}><i /></button>
            <span className="bc-btn bc-ghost" />
          </div>
        </>
      )}
      <button type="button" className="bc-x" onClick={() => { stop(); onClose(); }} aria-label={t('common.close') || 'Close'}>✕</button>
      <span className="bc-chip">{t('body.a.' + angle)}</span>
    </div>,
    document.body
  );
}
