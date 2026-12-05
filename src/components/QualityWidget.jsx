import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/index.jsx';
import { dayStr, getDay, useDiaryTick } from '../lib/diary.js';
import { dayQuality } from '../lib/quality.js';

// Маленька картка на головній: якість їжі за сьогодні.
export default function QualityWidget() {
  const { t } = useI18n();
  useDiaryTick();
  const q = dayQuality(getDay(dayStr()).f);
  return (
    <Link to="/diary" className="card stack fq-widget">
      <div className="row between"><b>{t('fq.title')}</b><span className="bd-big fq-w-n">{q ? q.score : '—'}</span></div>
      <span className="muted small">{q ? `${t('fq.fiber')} ${Math.round(q.fib)} ${t('cal.gram')}${q.share ? ` · ${t('fq.ultra').toLowerCase()} ${q.share.u}%` : ''}` : t('fq.none')}</span>
    </Link>
  );
}
