import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n/index.jsx';
import useScrollLock from '../lib/useScrollLock.js';
import { CARD } from '../lib/plates.js';

// Камера для їжі: зверху, посуд у колі, картка збоку (необов'язково), рівень нахилу.
// Коли телефон рівний ~2 с, кадр робиться сам (можна й кнопкою). Повертає { b64, url } — JPEG ≤1024 px.
const LEVEL_DEG = 7;
export default function FoodCamera({ open, plate, card, onShot, onClose }) {
  const { t } = useI18n();
  useScrollLock(open);
  const video = useRef(null);
  const stream = useRef(null);
  const file = useRef(null);
  const [fail, setFail] = useState(false);
  const [tilt, setTilt] = useState(null); // null — датчика нема
  const [hold, setHold] = useState(0);
  const holdAt = useRef(0);
  const done = useRef(false);

  const stop = useCallback(() => { if (stream.current) { stream.current.getTracks().forEach((x) => x.stop()); stream.current = null; } }, []);
  useEffect(() => {
    if (!open) { stop(); return undefined; }
    let off = false;
    done.current = false;
    holdAt.current = 0;
    setFail(false);
    setHold(0);
    (async () => {
      try {
        stop();
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (off) { s.getTracks().forEach((x) => x.stop()); return; }
        stream.current = s;
        if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}); }
      } catch { if (!off) setFail(true); }
    })();
    return () => { off = true; stop(); };
  }, [open, stop]);

  // Рівень: DeviceOrientation (на iPhone потрібен дозвіл, його просить кнопка відкриття камери нижче)
  useEffect(() => {
    if (!open) return undefined;
    const on = (e) => {
      if (e.beta == null || e.gamma == null) return;
      const d = Math.max(Math.abs(e.beta), Math.abs(e.gamma));
      setTilt(d);
      if (done.current) return;
      if (d <= LEVEL_DEG) {
        if (!holdAt.current) holdAt.current = Date.now();
        const sec = Date.now() - holdAt.current;
        setHold(Math.min(1, sec / 2000));
        if (sec >= 2000) shoot();
      } else { holdAt.current = 0; setHold(0); }
    };
    window.addEventListener('deviceorientation', on);
    return () => window.removeEventListener('deviceorientation', on);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const out = (src, w, h) => {
    if (done.current) return;
    done.current = true;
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
  const level = tilt != null && tilt <= LEVEL_DEG;
  return createPortal(
    <div className="bc-root fc-root" role="dialog" aria-modal="true" aria-label={t('fc.camera')}>
      {fail ? (
        <div className="bc-fail">
          <p>{t('body.ai.noCam')}</p>
          <input ref={file} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
          <button type="button" className="btn-primary" onClick={() => file.current && file.current.click()}>{t('body.ai.sys')}</button>
        </div>
      ) : (
        <>
          <video ref={video} className="bc-video" playsInline muted />
          <div className="fc-ring" style={{ borderColor: level ? '#9fcb6b' : '#fff' }} aria-hidden="true" />
          {card && <div className="fc-card" style={{ aspectRatio: CARD.w / CARD.h }} aria-hidden="true"><span>{t('fc.cardLbl')}</span></div>}
          <div className={'fc-lv' + (level ? ' ok' : '')} aria-live="polite">{tilt == null ? t('fc.noLevel') : level ? t('fc.level') : t('fc.hold')}</div>
          {plate && <div className="fc-plate">{plate.name} · {plate.cm} {t('fc.cm')}</div>}
          <div className="bc-tip">{t(card ? 'fc.tipCard' : 'fc.tip')}</div>
          <div className="bc-bar">
            <span className="bc-btn bc-ghost" />
            <button type="button" className="bc-shut" onClick={shoot} aria-label={t('body.ai.shoot')} style={hold > 0 ? { boxShadow: `0 0 0 ${3 + Math.round(hold * 6)}px #9fcb6b` } : undefined}><i /></button>
            <span className="bc-btn bc-ghost" />
          </div>
        </>
      )}
      <button type="button" className="bc-x" onClick={() => { stop(); onClose(); }} aria-label={t('common.close') || 'Close'}>✕</button>
    </div>,
    document.body
  );
}
