import { useEffect, useState } from 'react';
import { DETAILS, displayName } from '../lib/names.js';
import { useParams, useSearchParams } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import ChatThread from '../components/ChatThread.jsx';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../auth/index.jsx';

// Розмова тренера з окремим учнем.
export default function ChatAdminThread() {
  const { sid } = useParams();
  const [sp] = useSearchParams();
  const { isAdmin, user } = useAuth();
  const [auto, setAuto] = useState(undefined);
  const [name, setName] = useState('');
  useEffect(() => {
    if (!isAdmin) return;
    supabase.from('profiles').select('full_name, email, ' + DETAILS).eq('id', sid).maybeSingle().then(({ data }) => setName(displayName(data)));
  }, [sid, isAdmin]);
  const tq = sp.get('t');
  // Без ?t= (кнопка «Написати» в профілі учня): розмова з тренером учня; моя, якщо є, інакше перша, інакше загальна
  useEffect(() => {
    if (!isAdmin || tq !== null) return;
    Promise.all([supabase.from('student_trainers').select('trainer_id').eq('student_id', sid), user ? supabase.from('trainers').select('id').eq('user_id', user.id).maybeSingle() : Promise.resolve({ data: null })]).then(([a, b]) => {
      const ids = (a.data || []).map((x) => x.trainer_id);
      const mine = b.data && ids.includes(b.data.id) ? b.data.id : ids[0] || '';
      setAuto(mine);
    });
  }, [sid, tq, isAdmin, user]);
  const tid = tq !== null ? (tq === '0' ? '' : tq) : auto;
  if (!isAdmin || tid === undefined) return null;
  return (
    <main className="page">
      <TopBar title={name || '…'} to="/admin/chat" />
      <ChatThread key={tid} studentId={sid} trainerId={tid || null} admin />
    </main>
  );
}
