import { useEffect } from 'react';
import { useAuth } from '../auth/index.jsx';
import { refreshFeatures } from '../lib/features.js';
import { dailyMaintenance, syncDiary } from '../lib/diary.js';
import { refreshCfg, syncWorkouts, workoutMaintenance } from '../lib/workouts.js';

// Невидимий компонент: щоденна відправка/оновлення щоденника і відправка при згортанні застосунку (якщо є зміни).
export default function DiarySync() {
  const { user, isAdmin } = useAuth();
  useEffect(() => {
    if (!user) return undefined;
    dailyMaintenance(user);
    workoutMaintenance(user);
    refreshCfg(user);
    refreshFeatures(user, isAdmin);
    const hide = () => { if (document.visibilityState === 'hidden') { syncDiary(user); syncWorkouts(user); } };
    const show = () => { if (document.visibilityState === 'visible') { dailyMaintenance(user); workoutMaintenance(user); refreshCfg(user); refreshFeatures(user, isAdmin); } };
    document.addEventListener('visibilitychange', hide);
    document.addEventListener('visibilitychange', show);
    window.addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      document.removeEventListener('visibilitychange', show);
      window.removeEventListener('pagehide', hide);
    };
  }, [user, isAdmin]);
  return null;
}
