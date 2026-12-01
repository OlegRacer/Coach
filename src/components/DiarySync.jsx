import { useEffect } from 'react';
import { useAuth } from '../auth/index.jsx';
import { dailyMaintenance, syncDiary } from '../lib/diary.js';

// Невидимий компонент: щоденна відправка/оновлення щоденника і відправка при згортанні застосунку (якщо є зміни).
export default function DiarySync() {
  const { user } = useAuth();
  useEffect(() => {
    if (!user) return undefined;
    dailyMaintenance(user);
    const hide = () => { if (document.visibilityState === 'hidden') syncDiary(user); };
    const show = () => { if (document.visibilityState === 'visible') dailyMaintenance(user); };
    document.addEventListener('visibilitychange', hide);
    document.addEventListener('visibilitychange', show);
    window.addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      document.removeEventListener('visibilitychange', show);
      window.removeEventListener('pagehide', hide);
    };
  }, [user]);
  return null;
}
