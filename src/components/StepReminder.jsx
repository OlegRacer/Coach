import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { supabase } from '../lib/supabase.js';

// Нагадування про введення кроків: вмикач і час пушу. Налаштування лежить на сервері (step_reminders), копія на телефоні для швидкого показу.
const DEF = { enabled: false, at: '20:00' };
const key = (u) => 'steprem:' + u;
const read = (u) => { try { return { ...DEF, ...(JSON.parse(localStorage.getItem(key(u))) || {}) }; } catch { return DEF; } };

export default function StepReminder() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [v, setV] = useState(() => (user ? read(user.id) : DEF));
  const [err, setErr] = useState('');
  const timer = useRef(0);
  useEffect(() => {
    if (!user) return undefined;
    let dead = false;
    supabase.from('step_reminders').select('enabled,at').eq('user_id', user.id).maybeSingle().then(({ data }) => {
      if (dead || !data) return;
      const n = { enabled: !!data.enabled, at: String(data.at || '20:00').slice(0, 5) };
      setV(n);
      try { localStorage.setItem(key(user.id), JSON.stringify(n)); } catch { /* ignore */ }
    }, () => {});
    return () => { dead = true; clearTimeout(timer.current); };
  }, [user]);
  if (!user) return null;
  const save = (n) => {
    setV(n);
    try { localStorage.setItem(key(user.id), JSON.stringify(n)); } catch { /* ignore */ }
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const { error } = await supabase.from('step_reminders').upsert({ user_id: user.id, enabled: n.enabled, at: n.at, updated_at: new Date().toISOString() });
      setErr(error ? t('sr.error') : '');
    }, 500);
  };
  return (
    <div className="stack">
      <button type="button" className="set-row link-row push-row" role="switch" aria-checked={v.enabled} onClick={() => save({ ...v, enabled: !v.enabled })}>
        <span className="set-label">{t('sr.title')}</span>
        <span className={'sw' + (v.enabled ? ' on' : '')} aria-hidden="true"><i /></span>
      </button>
      {v.enabled && (
        <label className="set-row">
          <span className="set-label">{t('sr.time')}</span>
          <input type="time" className="input" value={v.at} onChange={(e) => e.target.value && save({ ...v, at: e.target.value })} aria-label={t('sr.time')} style={{ width: 'auto' }} />
        </label>
      )}
      <p className="muted small">{t('sr.hint')}</p>
      {err && <p className="err small" role="alert">{err}</p>}
    </div>
  );
}
