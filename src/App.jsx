import AppRoutes from './AppRoutes.jsx';
import UpdateBanner from './components/UpdateBanner.jsx';
import ScrollMemory from './components/ScrollMemory.jsx';
import OnboardingGate from './components/OnboardingGate.jsx';
import TabBar from './ui-next/TabBar.jsx';
import NextHome from './ui-next/NextHome.jsx';
import './ui-next/widgets.css';
import './ui-next/next-type.css';
import './ui-next/next.css';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Route, useNavigate } from 'react-router-dom';

// Усе, що не потрібне для першого екрана, вантажиться окремими файлами вже після показу домашньої сторінки
const ProfilePage = lazy(() => import('./ui-next/ProfilePage.jsx'));
const Tour = lazy(() => import('./tour/Tour.jsx'));
const PushBanner = lazy(() => import('./components/PushBanner.jsx'));
const DiarySync = lazy(() => import('./components/DiarySync.jsx'));
const PayWatcher = lazy(() => import('./components/PayWatcher.jsx'));
const Workouts = lazy(() => import('./pages/Workouts.jsx'));
const WorkoutEdit = lazy(() => import('./pages/WorkoutEdit.jsx'));
const WorkoutPlayer = lazy(() => import('./pages/WorkoutPlayer.jsx'));
const SharedWorkout = lazy(() => import('./pages/SharedWorkout.jsx'));
const Program = lazy(() => import('./pages/Program.jsx'));
const AdminWorkouts = lazy(() => import('./admin/AdminWorkouts.jsx'));

function useAfterPaint() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const go = () => setOk(true);
    const id = 'requestIdleCallback' in window ? window.requestIdleCallback(go, { timeout: 1500 }) : setTimeout(go, 600);
    return () => ('cancelIdleCallback' in window ? window.cancelIdleCallback(id) : clearTimeout(id));
  }, []);
  return ok;
}

// Тап по пушу, коли додаток уже відкритий: сервіс-воркер надсилає адресу, переходимо прямо в діалог.
function PushOpen() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return undefined;
    const on = (e) => {
      const d = e.data;
      if (!d || d.type !== 'push-open' || !d.url) return;
      try {
        const h = new URL(d.url).hash;
        if (h && h.startsWith('#/')) navigate(h.slice(1));
      } catch {
        /* ignore */
      }
    };
    navigator.serviceWorker.addEventListener('message', on);
    return () => navigator.serviceWorker.removeEventListener('message', on);
  }, [navigate]);
  return null;
}

export default function App() {
  const late = useAfterPaint();
  return (
    <div className="app">
      <ScrollMemory />
      <OnboardingGate />
      <UpdateBanner />
      {late && <Suspense fallback={null}><PayWatcher /><DiarySync /></Suspense>}
      <PushOpen />
      {late && <Suspense fallback={null}><PushBanner /><Tour /></Suspense>}
      <AppRoutes extra={<><Route path="/" element={<NextHome />} /><Route path="/profile" element={<ProfilePage />} /><Route path="/workouts" element={<Suspense fallback={null}><Workouts /></Suspense>} /><Route path="/workouts/new" element={<Suspense fallback={null}><WorkoutEdit /></Suspense>} /><Route path="/workouts/edit/:id" element={<Suspense fallback={null}><WorkoutEdit /></Suspense>} /><Route path="/workout/:kind/:id" element={<Suspense fallback={null}><WorkoutPlayer /></Suspense>} /><Route path="/t/:token" element={<Suspense fallback={null}><SharedWorkout /></Suspense>} /><Route path="/program/:id" element={<Suspense fallback={null}><Program /></Suspense>} /><Route path="/admin/workouts" element={<Suspense fallback={null}><AdminWorkouts /></Suspense>} /></>} />
      <TabBar />
    </div>
  );
}
