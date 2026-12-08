import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase.js';
import { useAuth } from '../auth/index.jsx';
import { photoPath, putPhoto, removePhotos, shrinkPhoto, uploadPhoto } from './chatPhotos.js';

const PAGE = 300;

// Підписка на зміни таблиці чату: нові повідомлення приходять без оновлення сторінки.
// Запасний варіант: перечитування за таймером і при поверненні у вкладку.
function useLive(filter, onChange, everyMs, table = 'chat_messages') {
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const name = 'chat:' + table + ':' + (filter || 'all') + ':' + Math.random().toString(36).slice(2, 7);
    const opts = { event: '*', schema: 'public', table };
    if (filter) opts.filter = filter;
    const ch = supabase.channel(name).on('postgres_changes', opts, () => cb.current()).subscribe();
    const tick = setInterval(() => document.visibilityState === 'visible' && cb.current(), everyMs);
    const vis = () => document.visibilityState === 'visible' && cb.current();
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', vis);
    return () => {
      clearInterval(tick);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('online', vis);
      supabase.removeChannel(ch);
    };
  }, [filter, everyMs, table]);
}

// Розмова учня: повідомлення, надсилання, редагування, видалення, закріплення, мут.
export function useThread(studentId, trainerId = null) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!studentId) return;
    const [m, mu] = await Promise.all([
      (trainerId ? supabase.from('chat_messages').select('*').eq('student_id', studentId).eq('trainer_id', trainerId) : supabase.from('chat_messages').select('*').eq('student_id', studentId).is('trainer_id', null)).order('created_at', { ascending: false }).limit(PAGE),
      supabase.from('chat_mutes').select('student_id').eq('student_id', studentId).maybeSingle()
    ]);
    if (!m.error) setMessages((m.data || []).slice().reverse());
    setMuted(!!mu.data);
    setLoading(false);
  }, [studentId, trainerId]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);
  useLive(studentId ? `student_id=eq.${studentId}` : null, load, 15000);

  // Прочитано: усе чуже, що зараз на екрані
  const unreadMine = messages.some((m) => !m.read_at && m.sender_id !== (user && user.id));
  useEffect(() => {
    if (!studentId || !unreadMine || document.visibilityState !== 'visible') return;
    supabase.rpc('chat_mark_read', { p_student: studentId, p_trainer: trainerId || null }).then(() => window.dispatchEvent(new Event('chat:read')));
  }, [studentId, trainerId, unreadMine]);

  const run = async (p) => {
    setError('');
    const { error: e } = await p;
    if (e) setError(e.message);
    await load();
    window.dispatchEvent(new Event('chat:read'));
    return !e;
  };
  return {
    messages,
    loading,
    muted,
    error,
    send: (text) => run(supabase.from('chat_messages').insert({ student_id: studentId, trainer_id: trainerId || null, sender_id: user.id, body: text.trim() })),
    // Фото: стискаємо, кладемо на сервер до доставки; копія лишається на пристрої відправника
    sendPhoto: async (file, caption = '') => {
      setError('');
      try {
        const id = crypto.randomUUID();
        const blob = await shrinkPhoto(file);
        const path = photoPath(studentId, id);
        const up = await uploadPhoto(path, blob);
        if (up.error) { setError(up.error.message); return false; }
        await putPhoto(id, blob);
        const { error: e } = await supabase.from('chat_messages').insert({ id, student_id: studentId, trainer_id: trainerId || null, sender_id: user.id, body: caption.trim(), has_photo: true, photo_path: path });
        if (e) { await removePhotos([path]); setError(e.message); return false; }
        await load();
        window.dispatchEvent(new Event('chat:read'));
        return true;
      } catch (e) { setError(String((e && e.message) || e)); return false; }
    },
    edit: (id, text) => run(supabase.rpc('chat_edit', { p_id: id, p_body: text.trim() })),
    remove: async (id) => {
      const m = messages.find((x) => x.id === id);
      if (m && m.photo_path) await removePhotos([m.photo_path]);
      return run(supabase.rpc('chat_delete', { p_id: id }));
    },
    pin: (id, pin) => run(supabase.rpc('chat_pin', { p_id: id, p_pin: pin })),
    setMute: (v) => run(supabase.rpc('chat_mute', { p_student: studentId, p_mute: v })),
    clear: async () => {
      await removePhotos(messages.filter((x) => x.photo_path && !x.pinned).map((x) => x.photo_path));
      return run(supabase.rpc('chat_clear', { p_student: studentId, p_trainer: trainerId || null }));
    }
  };
}

// Кількість непрочитаних (учню від тренера, тренеру від усіх) для значків.
export function useChatUnread() {
  const { user } = useAuth();
  const [n, setN] = useState(0);
  const load = useCallback(async () => {
    if (!user) return setN(0);
    const { data, error } = await supabase.rpc('chat_unread');
    if (!error && typeof data === 'number') setN(data);
  }, [user]);
  useEffect(() => {
    load();
    window.addEventListener('chat:read', load);
    return () => window.removeEventListener('chat:read', load);
  }, [load]);
  useLive(null, load, 60000);
  useLive(null, load, 60000, 'chat_group_messages');
  return n;
}

// Розмови учня: з кожним тренером, з яким було листування, і з поточним.
export function useStudentConvos() {
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase.rpc('chat_student_convos');
    if (!error) setRows(data || []);
    else setRows([]);
  }, [user]);
  useEffect(() => {
    load();
    window.addEventListener('chat:read', load);
    return () => window.removeEventListener('chat:read', load);
  }, [load]);
  useLive(null, load, 30000);
  return { rows, reload: load };
}

// Список розмов для тренера.
export function useThreads() {
  const [rows, setRows] = useState(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('chat_threads');
    if (!error) setRows(data || []);
  }, []);
  useEffect(() => {
    load();
    window.addEventListener('chat:read', load);
    return () => window.removeEventListener('chat:read', load);
  }, [load]);
  useLive(null, load, 20000);
  return { rows, reload: load };
}

// Які пуші приходять тренеру: { chat, payments } (true за замовчуванням).
export function useAdminPushPrefs() {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState({});
  useEffect(() => {
    if (!user) return;
    supabase.from('admin_push_prefs').select('prefs').eq('user_id', user.id).maybeSingle().then(({ data }) => setPrefs((data && data.prefs) || {}));
  }, [user]);
  const set = async (key, on) => {
    const next = { ...prefs, [key]: on };
    setPrefs(next);
    await supabase.from('admin_push_prefs').upsert({ user_id: user.id, prefs: next });
  };
  return { prefs, set };
}

// Розмова групи: ті самі дії, що й в особистій, але через окремі таблиці й функції.
export function useGroupThread(groupId) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [group, setGroup] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!groupId) return;
    const [m, g] = await Promise.all([
      supabase.rpc('chat_group_messages_get', { p_group: groupId, p_limit: PAGE }),
      supabase.from('chat_groups').select('id, title, students_can_write').eq('id', groupId).maybeSingle()
    ]);
    if (!m.error) setMessages(m.data || []);
    setGroup(g.data || null);
    setLoading(false);
  }, [groupId]);
  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);
  useLive(groupId ? `group_id=eq.${groupId}` : null, load, 15000, 'chat_group_messages');

  const last = messages.length ? messages[messages.length - 1].created_at : '';
  useEffect(() => {
    if (!groupId || document.visibilityState !== 'visible') return;
    supabase.rpc('chat_group_mark_read', { p_group: groupId }).then(() => window.dispatchEvent(new Event('chat:read')));
  }, [groupId, last]);

  const run = async (p) => {
    setError('');
    const { error: e } = await p;
    if (e) setError(e.message);
    await load();
    window.dispatchEvent(new Event('chat:read'));
    return !e;
  };
  return {
    messages,
    group,
    loading,
    muted: !!group && !group.students_can_write,
    error,
    send: (text) => run(supabase.from('chat_group_messages').insert({ group_id: groupId, sender_id: user.id, body: text.trim() })),
    edit: (id, text) => run(supabase.rpc('chat_group_edit', { p_id: id, p_body: text.trim() })),
    remove: (id) => run(supabase.rpc('chat_group_msg_delete', { p_id: id })),
    pin: (id, pin) => run(supabase.rpc('chat_group_pin', { p_id: id, p_pin: pin })),
    setMute: () => Promise.resolve(),
    clear: () => run(supabase.rpc('chat_group_clear', { p_group: groupId }))
  };
}

// Список груп поточного користувача (тренер бачить усі).
export function useGroups() {
  const [rows, setRows] = useState(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('chat_groups_list');
    if (!error) setRows(data || []);
  }, []);
  useEffect(() => {
    load();
    window.addEventListener('chat:read', load);
    return () => window.removeEventListener('chat:read', load);
  }, [load]);
  useLive(null, load, 30000, 'chat_group_messages');
  return { rows, reload: load };
}
