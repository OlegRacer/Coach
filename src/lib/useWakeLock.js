import { useEffect } from 'react';

// Не дає екрану гаснути, поки active=true (Screen Wake Lock). Після згортання/повернення вкладки замок беремо знову.
export default function useWakeLock(active) {
  useEffect(() => {
    if (!active || typeof navigator === 'undefined' || !navigator.wakeLock) return undefined;
    let lock = null;
    let gone = false;
    const take = async () => {
      try {
        if (gone || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
        lock = await navigator.wakeLock.request('screen');
        if (gone) { lock.release().catch(() => {}); lock = null; }
      } catch { /* не підтримується чи заборонено — просто пропускаємо */ }
    };
    const onVis = () => { if (document.visibilityState === 'visible') take(); };
    take();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', onVis);
      if (lock) lock.release().catch(() => {});
    };
  }, [active]);
}
