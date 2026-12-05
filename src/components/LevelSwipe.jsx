import { useEffect, useRef } from 'react';

// Свайп-шкала 1-10: гортаєш вліво-вправо, число по центру вибране. value міняється ззовні (інша зона) — шкала доїжджає сама.
const W = 56;
export default function LevelSwipe({ value, onChange, size = W, label }) {
  const ref = useRef(null);
  const quiet = useRef(false);
  const mine = useRef(value);
  const go = (v, smooth) => {
    const el = ref.current;
    if (!el) return;
    quiet.current = true;
    el.scrollTo({ left: (v - 1) * size, behavior: smooth ? 'smooth' : 'auto' });
    setTimeout(() => { quiet.current = false; }, smooth ? 350 : 60);
  };
  useEffect(() => {
    if (value !== mine.current) { mine.current = value; go(value || 5, true); }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { go(value || 5, false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = () => {
    if (quiet.current) return;
    const el = ref.current;
    const v = Math.max(1, Math.min(10, Math.round(el.scrollLeft / size) + 1));
    if (v !== mine.current) { mine.current = v; onChange(v); }
  };
  return (
    <div className="ls" style={{ '--ls-w': size + 'px' }} aria-label={label}>
      <div className="ls-track" ref={ref} onScroll={onScroll} role="slider" aria-valuemin={1} aria-valuemax={10} aria-valuenow={value || 0} tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'ArrowRight') onChange(Math.min(10, (value || 5) + 1)); if (e.key === 'ArrowLeft') onChange(Math.max(1, (value || 5) - 1)); }}>
        {Array.from({ length: 10 }, (_, i) => (
          <button key={i} type="button" className={'ls-n' + (value === i + 1 ? ' on' : '')} onClick={() => onChange(i + 1)} tabIndex={-1}>{i + 1}</button>
        ))}
      </div>
      <span className="ls-mk" aria-hidden="true" />
      <div className="ls-bar" aria-hidden="true" />
    </div>
  );
}
