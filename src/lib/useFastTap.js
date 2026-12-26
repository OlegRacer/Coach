import { useRef } from 'react';

// Кнопка, що спрацьовує з першого дотику. На iPhone після дотику верстка може зсунутися (клавіатура ховається, шторка опускається),
// і тоді браузер губить «click». Тому дію виконуємо на touchend, а наступний click ігноруємо.
// stopRef (необовʼязково) — ref з часом останнього скролу: дотик, що лише зупинив інерцію прокрутки, кнопку не натискає.
export default function useFastTap(action, stopRef) {
  const st = useRef(null);
  const last = useRef(0);
  const act = useRef(action);
  act.current = action;
  return {
    onTouchStart: (e) => {
      const t = e.touches[0];
      st.current = { x: t.clientX, y: t.clientY, ts: Date.now(), stop: !!stopRef && Date.now() - stopRef.current < 80 };
    },
    onTouchEnd: (e) => {
      const s = st.current;
      st.current = null;
      if (!s || s.stop) return;
      const t = e.changedTouches[0];
      if (Math.abs(t.clientX - s.x) > 10 || Math.abs(t.clientY - s.y) > 10 || Date.now() - s.ts > 700) return;
      if (e.cancelable) e.preventDefault();
      last.current = Date.now();
      act.current();
    },
    onClick: () => {
      if (Date.now() - last.current < 700) return;
      act.current();
    },
  };
}
