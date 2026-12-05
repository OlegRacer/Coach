import { useI18n } from '../i18n/index.jsx';
import { dayQuality, levelOf, weekQuality } from '../lib/quality.js';

const SegBar = ({ share, t }) => (
  <>
    <div className="fq-bar" role="img" aria-label={t('fq.proc')}>
      <i className="nv1" style={{ width: share.w + '%' }} /><i className="nv2" style={{ width: share.m + '%' }} /><i className="nv3" style={{ width: share.u + '%' }} />
    </div>
    <div className="fq-leg"><span><b className="nv1" />{t('fq.whole')} {share.w}%</span><span><b className="nv2" />{t('fq.mid')} {share.m}%</span><span><b className="nv3" />{t('fq.ultra')} {share.u}%</span></div>
  </>
);

// Якість дня: оцінка 0–100, клітковина проти норми, частки переробки. foods — страви дня (власні чи учня).
export function QualityCard({ foods }) {
  const { t } = useI18n();
  const q = dayQuality(foods);
  return (
    <section className="card stack">
      <h2 className="h2">{t('fq.title')}</h2>
      {!q ? <p className="muted small">{t('fq.none')}</p> : (
        <>
          <div className="fq-hero"><span className="bd-big">{q.score}<small> / 100</small></span><span className="muted">{t('fq.lvl.' + levelOf(q.score))}</span></div>
          {(q.lackFib || q.tooUltra) && <p className="muted small">{[q.lackFib ? t('fq.lackFib') : '', q.tooUltra ? t('fq.tooUltra') : ''].filter(Boolean).join(' · ')}</p>}
          <div className="row between"><span>{t('fq.fiber')}</span><b>{Math.round(q.fib)} {t('fq.of')} {q.norm} {t('cal.gram')}</b></div>
          <div className="fq-bar"><i className="nv1" style={{ width: Math.min(100, q.norm ? (q.fib / q.norm) * 100 : 0) + '%' }} /></div>
          {q.share && <><div className="row between"><span>{t('fq.proc')}</span><b>{q.share.u}% {t('fq.ultra').toLowerCase()}</b></div><SegBar share={q.share} t={t} /></>}
          {q.incomplete && <p className="muted small">{t('fq.partial')}</p>}
        </>
      )}
    </section>
  );
}

// Тиждень: середня оцінка, стовпчики по днях. dayFoods — 7 списків страв (від давнього до сьогодні), labels — підписи днів.
export function QualityWeek({ dayFoods, labels }) {
  const { t } = useI18n();
  const w = weekQuality(dayFoods);
  if (!w.n) return null;
  return (
    <section className="card stack">
      <h2 className="h2">{t('fq.week')}</h2>
      <div className="fq-hero"><span className="bd-big">{w.score}<small> / 100</small></span></div>
      <div className="fq-days">{w.days.map((q, i) => <i key={i} style={{ height: (q ? Math.max(6, q.score) : 4) + '%', opacity: q ? 1 : 0.25 }} />)}</div>
      <div className="fq-dl">{labels.map((l, i) => <span key={i}>{l}</span>)}</div>
      <div className="row between"><span>{t('fq.fibAvg')}</span><b>{w.fib} {t('cal.gram')}</b></div>
      <div className="row between"><span>{t('fq.ultraAvg')}</span><b>{w.ultra}%</b></div>
    </section>
  );
}
