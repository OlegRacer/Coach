import { useEffect, useRef, useState } from 'react';

// Закриття шторки свайпом вниз: працює з будь-якого місця шторки (коли вона прокручена до верху) і від швидкого помаху.
// Повертає [ref для шторки, зсув у px для style].
function innerScrolled(node, root) {
  for (let n = node; n && n !== root && n.nodeType === 1; n = n.parentElement) {
    if (n.scrollTop > 0) return true;
    const st = getComputedStyle(n);
    if (/(auto|scroll)/.test(st.overflowY) && n.scrollHeight > n.clientHeight + 1) return true;
  }
  return false;
}

export default function useSheetDrag(open, onClose) {
  const ref = useRef(null);
  const [drag, setDrag] = useState(0);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const el = ref.current;
    if (!open || !el) return undefined;
    let y0 = null;
    let x0 = 0;
    let tgt = null;
    let dy = 0;
    let t0 = 0;
    let active = false;
    const start = (e) => {
      y0 = e.touches[0].clientY;
      x0 = e.touches[0].clientX;
      tgt = e.target;
      t0 = Date.now();
      dy = 0;
      active = false;
    };
    const move = (e) => {
      if (y0 == null) return;
      const y = e.touches[0].clientY;
      if (!active) {
        // усередині вкладеного списку, що прокручується, або при горизонтальному русі — це не закриття шторки
        if (innerScrolled(tgt, el) || Math.abs(e.touches[0].clientX - x0) > Math.abs(y - y0)) { y0 = y; x0 = e.touches[0].clientX; t0 = Date.now(); return; }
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
