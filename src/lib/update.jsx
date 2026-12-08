import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const UpdateContext = createContext(null);
const CHECK_EVERY_MS = 30 * 60 * 1000;

// Оновлення застосунку. iPhone не перезавантажує ярлик з екрана сам, тому:
// 1) перевіряємо нову версію кожного разу, коли застосунок знову відкривають, і раз на пів години;
// 2) коли нова версія вже завантажена, показуємо плашку «Оновити» (UpdateBanner);
// 3) у налаштуваннях є кнопка «Перевірити оновлення» (check).
export function UpdateProvider({ children }) {
  const reg = useRef(null);
  const [checking, setChecking] = useState(false);
  const [upToDate, setUpToDate] = useState(false);
  const [applying, setApplying] = useState(false);

  const {
    needRefresh: [needRefresh],
    updateServiceWorker
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      reg.current = registration || null;
      // перевірка одразу при запуску застосунку
      try {
        if (registration && navigator.onLine) registration.update().catch(() => {});
      } catch {
        /* ignore */
      }
    }
  });

  const ping = useCallback(async () => {
    try {
      if (reg.current && navigator.onLine) await reg.current.update();
    } catch {
      /* без інтернету перевірка пропускається */
    }
  }, []);

  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && ping();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', ping);
    const timer = setInterval(ping, CHECK_EVERY_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', ping);
      clearInterval(timer);
    };
  }, [ping]);

  const check = useCallback(async () => {
    setUpToDate(false);
    setChecking(true);
    await ping();
    // дати воркеру хвилину, щоб повідомити про нову версію
    await new Promise((r) => setTimeout(r, 1200));
    setChecking(false);
    setUpToDate(true);
  }, [ping]);

  // Після натискання «Оновити» ще хвилину не показуємо плашку знову: CDN (GitHub Pages) може коротко віддавати стару версію.
  const apply = useCallback(() => {
    setApplying(true); // поки йде оновлення, плашка зникає
    try {
      localStorage.setItem('upd-applied', String(Date.now()));
    } catch {
      /* ignore */
    }
    return updateServiceWorker(true);
  }, [updateServiceWorker]);
  const justApplied = (() => {
    try {
      return Date.now() - Number(localStorage.getItem('upd-applied') || 0) < 90 * 1000;
    } catch {
      return false;
    }
  })();

  // Нова версія знайшлась одразу після запуску (перші 25 с, учень ще нічого не вводив): оновлюємо без кнопки.
  // Пізніше лише плашка «Оновити», щоб не перезавантажити застосунок посеред запису тренування чи вибору фото.
  const boot = useRef(Date.now());
  useEffect(() => {
    if (needRefresh && !justApplied && !applying && Date.now() - boot.current < 25000) apply();
  }, [needRefresh]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo(
    () => ({ needRefresh: needRefresh && !justApplied && !applying, apply, check, checking, upToDate, applying }),
    [needRefresh, justApplied, applying, apply, check, checking, upToDate]
  );
  return <UpdateContext.Provider value={value}>{children}</UpdateContext.Provider>;
}

export function useUpdate() {
  return useContext(UpdateContext);
}
