import { useI18n } from '../i18n/index.jsx';
import { FIELDS, compose } from '../lib/body.js';

const fmt = (n, d = 1) => String(Math.round(n * 10 ** d) / 10 ** d).replace('.', ',');
const sgn = (n) => (n > 0 ? '+' : '') + fmt(n);

function Chart({ pts }) {
  const W = 300, H = 90;
  if (pts.length < 2) return null;
  const ys = pts.map((p) => p.y);
  const lo = Math.min(...ys) - 0.5, hi = Math.max(...ys) + 0.5;
  const t0 = new Date(pts[0].day).getTime();
  const t1 = new Date(pts[pts.length - 1].day).getTime() || t0 + 1;
  const px = (d) => 8 + ((new Date(d).getTime() - t0) / Math.max(1, t1 - t0)) * (W - 16);
  const py = (y) => H - 8 - ((y - lo) / (hi - lo)) * (H - 16);
  return (
    <svg className="wt-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="body fat">
      <polyline points={pts.map((p) => `${px(p.day).toFixed(1)},${py(p.y).toFixed(1)}`).join(' ')} fill="none" stroke="var(--g-a, #bcdd8f)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map((p) => <circle key={p.day} cx={px(p.day)} cy={py(p.y)} r="3.5" fill="var(--g-a, #bcdd8f)" />)}
    </svg>
  );
}

// Підсумок замірів: % жиру, динаміка, жир/суха маса/вага, обхвати зі зміною. Спільне для учня й тренера.
// list — заміри {day, v}, відсортовані за датою; weightAt(day) — вага на дату.
export default function BodyStats({ list, gender, height, weightAt }) {
  const { t, locale } = useI18n();
  if (!list.length) return <p className="muted small">{t('body.none')}</p>;
  const last = list[list.length - 1];
  const prev = list.length > 1 ? list[list.length - 2] : null;
  const comp = (m) => compose(m.v, gender, height, weightAt(m.day));
  const c = comp(last);
  const pts = list.map((m) => ({ day: m.day, y: (comp(m) || {}).bf })).filter((p) => p.y != null);
  // порівняння з заміром приблизно 4 тижні тому (або з першим)
  const ref = [...list].reverse().find((m) => m.day <= new Date(new Date(last.day).getTime() - 25 * 86400000).toISOString().slice(0, 10)) || (list.length > 1 ? list[0] : null);
  const cr = ref ? comp(ref) : null;
  const dBf = c && cr ? Math.round((c.bf - cr.bf) * 10) / 10 : null;
  const date = (d) => new Date(d + 'T12:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <>
      <section className="card stack bd-hero">
        {c ? (
          <>
            <span className="muted small">{t('body.bfLabel')}</span>
            <div className="bd-big">{fmt(c.bf)}<small> %</small></div>
            {dBf != null && dBf !== 0 && <span className="muted small">{dBf < 0 ? '↓' : '↑'} {fmt(Math.abs(dBf))}% {t('body.since', { d: date(ref.day) })}</span>}
            <Chart pts={pts} />
            <div className="bd-pills">
              <div><b>{fmt(c.fat)}</b><span>{t('body.fatKg')}</span></div>
              <div><b>{fmt(c.lean)}</b><span>{t('body.leanKg')}</span></div>
              <div><b>{fmt(c.weight)}</b><span>{t('body.weightKg')}</span></div>
            </div>
            <span className="muted small">{t('body.estimate')}</span>
          </>
        ) : <p className="muted small">{t('body.needMain')}</p>}
      </section>
      <section className="card stack">
        <div className="row between"><h2 className="h2">{t('body.girths')}</h2><span className="muted small">{date(last.day)}</span></div>
        {FIELDS.filter((k) => last.v[k]).map((k) => {
          const d = prev && prev.v[k] ? Math.round((last.v[k] - prev.v[k]) * 10) / 10 : null;
          return (
            <div className="row between" key={k}>
              <span>{t('body.f.' + k)}</span>
              <b>{fmt(last.v[k])} {t('body.cm')} {d ? <span className={'bd-tag' + (d < 0 ? ' dn' : '')}>{sgn(d)}</span> : null}</b>
            </div>
          );
        })}
      </section>
    </>
  );
}
