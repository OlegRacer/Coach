import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL } from '../lib/content.jsx';
import Icon from './Icon.jsx';

const cacheKey = (id) => 'mypacks:' + id;

// Куплені пакети на головному екрані: назва, термін, посилання на розділи й вправи пакета.
export default function PackagesBlock() {
  const { user, isAdmin } = useAuth();
  const { t, locale } = useI18n();
  const L = useL();
  const { rawSections, exercise } = useContent();
  const [packs, setPacks] = useState(() => {
    try { return JSON.parse(localStorage.getItem(user ? cacheKey(user.id) : 'mypacks:-') || '[]'); } catch { return []; }
  });

  useEffect(() => {
    if (!user || isAdmin) return;
    supabase
      .from('student_packages')
      .select('id, plan, expires_at, closed_at')
      .eq('student_id', user.id)
      .is('closed_at', null)
      .order('granted_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) return;
        const list = (data || []).filter((p) => new Date(p.expires_at).getTime() > Date.now());
        setPacks(list);
        try { localStorage.setItem(cacheKey(user.id), JSON.stringify(list)); } catch { /* ignore */ }
      });
  }, [user, isAdmin]);

  const live = packs.filter((p) => new Date(p.expires_at).getTime() > Date.now());
  if (isAdmin || !live.length) return null;
  const secOf = (id) => rawSections.find((s) => s.id === id);
  const toOf = (s) => (s.kind === 'anatomy' ? '/anatomy' : s.kind === 'calories' ? '/calories' : `/section/${s.id}`);

  return (
    <section className="stack packs-block">
      <h2 className="h2 section-title">{t('packs.title')}</h2>
      {live.map((p) => {
        const secs = (p.plan.sections || []).map(secOf).filter(Boolean);
        const exs = (p.plan.exercises || []).map((id) => exercise(id)).filter(Boolean);
        const until = new Date(p.expires_at).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
        const n = secs.length + exs.length;
        return (
          <details key={p.id} className="card pack-card">
            <summary>
              <span className="pack-title">{L(p.plan.title)}<small className="muted">{t('access.until', { date: until })}{p.plan.coaching ? ` · ${t('coach.planTag')}` : ''}</small></span>
              <span className="pack-count muted">{n || ''}</span>
            </summary>
            <div className="pack-list">
              {secs.map((s) => (
                <Link key={s.id} to={toOf(s)} className="pack-link"><span>{L(s.title)}</span><Icon name="chevron" size={18} /></Link>
              ))}
              {exs.map((e) => (
                <Link key={e.id} to={`/exercise/${e.id}`} className="pack-link"><span>{L(e.title)}</span><Icon name="chevron" size={18} /></Link>
              ))}
              {p.plan.coaching && <Link to="/schedule" className="pack-link"><span>{t('coach.planTag')}</span><Icon name="chevron" size={18} /></Link>}
              {!n && !p.plan.coaching && <span className="muted small">{t('packs.empty')}</span>}
            </div>
          </details>
        );
      })}
    </section>
  );
}
