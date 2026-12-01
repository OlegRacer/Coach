import { useEffect, useRef, useState } from 'react';

// Закриття шторки свайпом вниз: працює з будь-якого місця шторки (коли вона прокручена до верху) і від швидкого помаху.
// Повертає [ref для шторки, зсув у px для style].
export default function useSheetDrag(open, onClose) {
  const ref = useRef(null);
  const [drag, setDrag] = useState(0);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const el = ref.current;
    if (!open || !el) return undefined;
    let y0 = null;
    let dy = 0;
    let t0 = 0;
    let active = false;
    const start = (e) => {
      y0 = e.touches[0].clientY;
      t0 = Date.now();
      dy = 0;
      active = false;
    };
    const move = (e) => {
      if (y0 == null) return;
      const y = e.touches[0].clientY;
      if (!active) {
        // вміст ще прокручений — це звичайний скрол усередині шторки; відлік жесту починаємо, коли дійшли до верху
        if (el.scrollTop > 0 || y < y0) { y0 = y; t0 = Date.now(); return; }
        if (y - y0 < 6) return;
        active = true;
      }
      e.preventDefault();
      dy = Math.max(0, y - y0);
      setDrag(dy);
    };
    const end = () => {
      if (y0 == null) return;
      const fast = dy > 30 && Date.now() - t0 < 300;
      const shut = active && (dy > 80 || fast);
      y0 = null;
      active = false;
      setDrag(0);
      if (shut) close.current();
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [open]);
  return [ref, drag];
}
