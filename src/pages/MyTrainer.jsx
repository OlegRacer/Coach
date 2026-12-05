import { useEffect, useState } from 'react';
import TopBar from '../components/TopBar.jsx';
import Icon from '../components/Icon.jsx';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';

// Учень вибирає свого тренера: йому йдуть повідомлення з чату. Змінити можна будь-коли.
export default function MyTrainer() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [list, setList] = useState(null);
  const [mine, setMine] = useState(null);
  const [err, setErr] = useState('');
  const load = async () => {
    const [a, b] = await Promise.all([
      supabase.from('trainers').select('id, name, about, user_id').not('user_id', 'is', null).order('sort').order('created_at'),
      user ? supabase.from('student_trainers').select('trainer_id').eq('student_id', user.id) : Promise.resolve({ data: [] })
    ]);
    if (a.error) { setErr(a.error.message + ' — ' + t('wk.runSql')); setList([]); return; }
    setList(a.data || []);
    setMine(((b.data || [])[0] || {}).trainer_id || null);
  };
  useEffect(() => { load(); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = async (id) => {
    setErr('');
    const next = mine === id ? null : id;
    setMine(next);
    const { error } = await supabase.rpc('choose_trainer', { p_trainer: next });
    if (error) { setErr(error.message); load(); }
  };
  const ini = (n) => n.split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
  return (
    <main className="page">
      <TopBar title={t('trainer.title')} to="/profile" />
      <p className="muted small">{t('trainer.hint')}</p>
      {err && <p className="err" role="alert">{err}</p>}
      {list && !list.length && !err && <p className="muted">{t('trainer.empty')}</p>}
      <div className="stack">
        {(list || []).map((x) => (
          <button key={x.id} type="button" className={'card mt-row' + (mine === x.id ? ' on' : '')} aria-pressed={mine === x.id} onClick={() => pick(x.id)}>
            <span className="mt-av" aria-hidden="true">{ini(x.name)}</span>
            <span className="mt-main"><b>{x.name}</b>{x.about && <span className="muted small">{x.about}</span>}</span>
            {mine === x.id && <Icon name="check" size={22} />}
          </button>
        ))}
      </div>
      {mine && <button type="button" className="link-btn" onClick={() => pick(mine)}>{t('trainer.clear')}</button>}
    </main>
  );
}
