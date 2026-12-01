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
    // клавіатура (iOS) не перекриває поля: піднімаємо шторку на висоту клавіатури й обмежуємо її висоту видимою областю
    const vv = window.visualViewport;
    const fit = () => {
      if (!vv) return;
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      el.style.setProperty('--kb', kb + 'px');
      el.style.setProperty('--vvh', vv.height + 'px');
    };
    const onFocus = (e) => {
      const t = e.target;
      if (t && t.closest && t.closest('.sheet') && /^(INPUT|TEXTAREA)$/.test(t.tagName)) setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 320);
    };
    fit();
    if (vv) {
      vv.addEventListener('resize', fit);
      vv.addEventListener('scroll', fit);
    }
    document.addEventListener('focusin', onFocus);
    return () => {
      if (vv) {
        vv.removeEventListener('resize', fit);
        vv.removeEventListener('scroll', fit);
      }
      document.removeEventListener('focusin', onFocus);
      el.style.removeProperty('--kb');
      el.style.removeProperty('--vvh');
      el.classList.remove('sheet-lock');
      document.removeEventListener('touchmove', stop);
    };
  }, [open]);
}
