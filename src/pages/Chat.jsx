import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import TopBar from '../components/TopBar.jsx';
import ChatThread from '../components/ChatThread.jsx';
import Icon from '../components/Icon.jsx';
import { supabase } from '../lib/supabase.js';
import { useGroups, useStudentConvos } from '../lib/chat.js';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';

// Чат учня: список розмов (кожен тренер окремо, як у месенджері, і групи); «+» внизу відкриває вибір тренера.
export default function Chat({ personal = false }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { rows } = useGroups();
  const convos = useStudentConvos();
  const [trainers, setTrainers] = useState(null);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    if (!user) return;
    supabase.from('trainers').select('id, name').not('user_id', 'is', null).order('sort').order('created_at').then(({ data, error }) => setTrainers(error ? [] : data || []));
  }, [user]);

  if (!user) return <main className="page"><TopBar title={t('chat.title')} to="/profile" /><p className="muted">{t('chat.needLogin')}</p></main>;
  if (!rows || !trainers || !convos.rows) return <main className="page"><TopBar title={t('chat.title')} to="/profile" /></main>;
  // Тренерів з акаунтами ще немає: стара єдина розмова
  if (personal || (!trainers.length && !rows.length)) {
    return (
      <main className="page">
        <TopBar title={t('chat.title')} to={rows.length ? '/chat' : '/profile'} />
        <ChatThread studentId={user.id} />
      </main>
    );
  }
  const cv = convos.rows.filter((c) => c.trainer_id && (c.last_at || c.is_current));
  return (
    <main className="page">
      <TopBar title={t('chat.chats')} to="/profile" />
      <div className="stack">
        {cv.map((c) => (
          <Link key={c.trainer_id} to={`/chat/t/${c.trainer_id}`} className="list-item chat-thread-row">
            <span className="list-main">
              <b>{c.trainer_name}</b>
              {c.last_body && <span className="muted small chat-last">{c.last_body}</span>}
            </span>
            {c.unread > 0 && <span className="badge-count">{c.unread}</span>}
            <span className="muted"><Icon name="chevron" size={20} /></span>
          </Link>
        ))}
        {rows.map((g) => (
          <Link key={g.id} to={`/chat/g/${g.id}`} className="list-item chat-thread-row">
            <span className="list-main">
              <b>{g.title}</b>
              {g.last_body && <span className="muted small chat-last">{g.last_name ? g.last_name + ': ' : ''}{g.last_body}</span>}
            </span>
            {g.unread > 0 && <span className="badge-count">{g.unread}</span>}
            <span className="muted"><Icon name="chevron" size={20} /></span>
          </Link>
        ))}
        {!cv.length && !rows.length && <p className="muted">{t('chat.pickHint')}</p>}
      </div>
      {menu && (
        <div className="chat-fab-menu" role="menu">
          <span className="muted small">{t('chat.writeTo')}</span>
          {trainers.map((tr) => (
            <Link key={tr.id} to={`/chat/t/${tr.id}`} className="list-item" role="menuitem"><span className="list-main"><b>{tr.name}</b></span></Link>
          ))}
        </div>
      )}
      {trainers.length > 0 && (
        <button type="button" className="chat-fab" aria-label={t('chat.new')} aria-expanded={menu} onClick={() => setMenu((v) => !v)}>{menu ? '×' : '+'}</button>
      )}
    </main>
  );
}

// Розмова учня з одним тренером
export function ChatTrainerPage() {
  const { tid } = useParams();
  const { user } = useAuth();
  const { t } = useI18n();
  const [name, setName] = useState('…');
  useEffect(() => {
    supabase.from('trainers').select('name').eq('id', tid).maybeSingle().then(({ data }) => setName((data && data.name) || t('chat.title')));
  }, [tid, t]);
  if (!user) return null;
  return (
    <main className="page">
      <TopBar title={name} to="/chat" />
      <ChatThread key={tid} studentId={user.id} trainerId={tid} />
    </main>
  );
}

// Розмова групи (учень)
export function ChatGroupPage() {
  const { gid } = useParams();
  const { rows } = useGroups();
  const g = (rows || []).find((x) => x.id === gid);
  return (
    <main className="page">
      <TopBar title={(g && g.title) || '…'} to="/chat" />
      <ChatThread groupId={gid} />
    </main>
  );
}
