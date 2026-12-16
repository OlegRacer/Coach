import { useCallback, useEffect, useState } from 'react';

// Вкладки розкладу (мій розклад, БЖВ, щоденник, тренери): порядок і вимкнені. Зберігається на цьому телефоні.
const key = (uid) => 'sched:tabs:v1:' + (uid || 'guest');
const read = (uid) => { try { const v = JSON.parse(localStorage.getItem(key(uid))); return { order: Array.isArray(v && v.order) ? v.order : [], off: Array.isArray(v && v.off) ? v.off : [] }; } catch { return { order: [], off: [] }; } };

export function useSchedTabs(uid, all) {
  const [st, setSt] = useState(() => read(uid));
  useEffect(() => { setSt(read(uid)); }, [uid]);
  const put = useCallback((n) => { setSt(n); try { localStorage.setItem(key(uid), JSON.stringify(n)); } catch { /* ignore */ } }, [uid]);
  const ordered = [...st.order.filter((k) => all.includes(k)), ...all.filter((k) => !st.order.includes(k))];
  const off = st.off.filter((k) => all.includes(k));
  let tabs = ordered.filter((k) => !off.includes(k));
  if (!tabs.length) tabs = ['mine'];
  const setOff = (k, v) => put({ order: ordered, off: v ? [...new Set([...st.off, k])] : st.off.filter((x) => x !== k) });
  const move = (k, d) => {
    const i = ordered.indexOf(k), j = i + d;
    if (i < 0 || j < 0 || j >= ordered.length) return;
    const a = ordered.slice();
    [a[i], a[j]] = [a[j], a[i]];
    put({ order: a, off: st.off });
  };
  const reset = () => put({ order: [], off: [] });
  return { tabs, ordered, off, setOff, move, reset };
}
