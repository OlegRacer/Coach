import { useEffect } from 'react';

// Поки відкрита шторка, сторінка під нею не гортається (і на iOS теж).
export default function useScrollLock(open) {
  useEffect(() => {
    if (!open) return undefined;
    const el = document.documentElement;
    el.classList.add('sheet-lock');
    // дотик поза самою шторкою (фон) не гортає сторінку
    const stop = (e) => {
      if (!(e.target.closest && e.target.closest('.sheet'))) e.preventDefault();
    };
    document.addEventListener('touchmove', stop, { passive: false });
    return () => {
      el.classList.remove('sheet-lock');
      document.removeEventListener('touchmove', stop);
    };
  }, [open]);
}
