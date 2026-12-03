import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL } from '../lib/content.jsx';
import Icon from './Icon.jsx';
import SectionTile from './SectionIcon.jsx';

const cacheKey = (id) => 'mypacks:' + id;

// Активні куплені пакети учня, у яких є розділи чи вправи (пакети лише з веденням не показуємо).
export function usePacks() {
  const { user, isAdmin } = useAuth();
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

  if (isAdmin) return [];
  return packs.filter((p) => new Date(p.expires_at).getTime() > Date.now() && ((p.plan.sections || []).length + (p.plan.exercises || []).length) > 0);
}

// Підпис і плитка пакета (як плитка розділу).
export function PackTile({ p, onClick, tabIndex }) {
  const { t, locale } = useI18n();
  const L = useL();
  const { rawSections } = useContent();
  const first = (p.plan.sections || []).map((id) => rawSections.find((s) => s.id === id)).find(Boolean);
  const n = (p.plan.sections || []).length + (p.plan.exercises || []).length;
  const until = new Date(p.expires_at).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  const to = `/pack/${p.id}`;
  return (
    <Link to={to} onClick={onClick ? (e) => onClick(e, to) : undefined} tabIndex={tabIndex} draggable={false} className="tile">
      <SectionTile section={{ icon: first?.icon || 'program', color: first?.color || '#9fcb6b' }} size={32} />
      <span className="tile-text">
        <span className="tile-title">{L(p.plan.title)}</span>
        <span className="muted small">{t('access.until', { date: until })} · {t('packs.count', { n })}</span>
      </span>
      <span className="muted"><Icon name="chevron" size={22} /></span>
    </Link>
  );
}

// Класичний вигляд: плитки пакетів на початку сітки розділів.
export default function PackagesBlock() {
  const live = usePacks();
  return live.map((p) => (
    <div key={p.id} className="edit-wrap"><PackTile p={p} /></div>
  ));
}
