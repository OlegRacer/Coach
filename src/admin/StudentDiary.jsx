import { useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { WeightChart } from '../pages/Diary.jsx';
import { QualityCard } from '../components/QualityCard.jsx';
import { supabase } from '../lib/supabase.js';
import { useI18n } from '../i18n/index.jsx';

const pad = (n) => String(n).padStart(2, '0');
const ds = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Тренер дивиться щоденник учня (вода, БЖВ, вага) — лише поки діє ведення.
export default function StudentDiary({ studentId }) {
  const { t, locale } = useI18n();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [sel, setSel] = useState(ds(now));
  const [logs, setLogs] = useState({});
  const [wts, setWts] = useState([]);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    (async () => {
      setLoading(true);
      const from = ds(new Date(ym.y, ym.m, 1));
      const to = ds(new Date(ym.y, ym.m + 1, 0));
      const [a, b] = await Promise.all([
        supabase.from('daily_log').select('*').eq('user_id', studentId).gte('day', from).lte('day', to),
        supabase.from('weight_log').select('day,kg').eq('user_id', studentId).order('day')
      ]);
      if (!live) return;
      setErr(a.error ? a.error.message : '');
      const map = {};
      (a.data || []).forEach((r) => { map[r.day] = r; });
      setLogs(map);
      setWts(b.data || []);
      setLoading(false);
    })();
    return () => { live = false; };
  }, [studentId, ym]);

  const cells = useMemo(() => {
    const first = new Date(ym.y, ym.m, 1);
    const lead = (first.getDay() + 6) % 7;
    const n = new Date(ym.y, ym.m + 1, 0).getDate();
    return [...Array.from({ length: lead }, () => null), ...Array.from({ length: n }, (_, i) => new Date(ym.y, ym.m, i + 1))];
  }, [ym]);
  const monthName = new Date(ym.y, ym.m, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  const move = (d) => { const x = new Date(ym.y, ym.m + d, 1); setYm({ y: x.getFullYear(), m: x.getMonth() }); };
  const wOf = (k) => wts.find((x) => x.day === k);
  const cur = logs[sel];
  const water = (cur && Array.isArray(cur.water) ? cur.water : []);
  const food = (cur && Array.isArray(cur.food) ? cur.food : []);
  const sum = (k) => Math.round(food.reduce((a, e) => a + (Number(e[k]) || 0), 0));
  const wd = [1, 2, 3, 4, 5, 6, 7].map((n) => t(`day.short.${n}`));
  const selLabel = new Date(sel).toLocaleDateString(locale, { day: 'numeric', month: 'long' });
  const recent = wts.slice(-12);

  return (
    <div className="stack">
      {err && <p className="err" role="alert">{err}</p>}
      <div className="dy-head">
        <button type="button" className="cw-round" onClick={() => move(-1)} aria-label={t('sched.prevMonth')}><Icon name="back" size={20} /></button>
        <h2 className="h2 dy-month">{monthName}</h2>
        <button type="button" className="cw-round" onClick={() => move(1)} aria-label={t('sched.nextMonth')}><Icon name="chevron" size={20} /></button>
      </div>
      <div className="dy-grid" aria-hidden="true">{wd.map((x) => <span key={x} className="dy-wd">{x}</span>)}</div>
      <div className="dy-grid" style={{ opacity: loading ? 0.6 : 1 }}>
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const k = ds(d);
          const r = logs[k];
          const w = r ? Number(r.water_ml) || 0 : 0;
          const kc = r ? Number(r.kcal) || 0 : 0;
          return (
            <button type="button" key={k} className={'dy-day' + (k === sel ? ' sel' : '') + (k === ds(now) ? ' today' : '')} onClick={() => setSel(k)}>
              <b>{d.getDate()}</b>
              <span className="dy-bars">
                <i className="dy-w" style={{ height: 3 + Math.min(1, w / 2500) * 13 + 'px', opacity: w ? 1 : 0.15 }} />
                <i className="dy-k" style={{ height: 3 + Math.min(1, kc / 2500) * 13 + 'px', opacity: kc ? 1 : 0.15 }} />
                {wOf(k) && <i className="dy-m" />}
              </span>
            </button>
          );
        })}
      </div>
      <div className="dy-legend"><span><i className="dy-w" />{t('water.title')}</span><span><i className="dy-k" />{t('food.kcal')}</span><span><i className="dy-m" />{t('weight.title')}</span></div>

      <h3 className="h3">{selLabel}</h3>
      <div className="fd-bals">
        <div className="fd-bal"><span>{t('water.title')}</span><b>{cur ? Number(cur.water_ml) || 0 : 0} {t('water.ml')}</b></div>
        <div className="fd-bal"><span>{t('food.kcal')}</span><b>{cur ? Number(cur.kcal) || 0 : 0} {t('cw.unit')}</b></div>
        <div className="fd-bal"><span>{t('cal.macro.protein')}</span><b>{sum('p')} {t('cal.gram')}</b></div>
        <div className="fd-bal"><span>{t('cal.macro.fat')}</span><b>{sum('f')} {t('cal.gram')}</b></div>
        <div className="fd-bal"><span>{t('cal.macro.carbs')}</span><b>{sum('c')} {t('cal.gram')}</b></div>
      </div>
      {wOf(sel) && <div className="dy-wline">{t('weight.title')}: <b>{wOf(sel).kg} {t('weight.kg')}</b></div>}
      {water.length > 0 && (
        <div className="macro-food-list">
          {water.map((e, i) => (
            <div className="macro-food-row" key={e.id || i}>
              <span className="macro-food-name">{e.drink ? t('drink.' + e.drink) : t('water.title')}<small className="muted">{e.raw_ml && e.raw_ml !== e.ml ? `${e.raw_ml} ${t('water.ml')}` : ''}{e.ts ? ' ' + new Date(e.ts).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : ''}</small></span>
              <span className="macro-food-g"><b>{e.ml > 0 ? '+' : ''}{e.ml} {t('water.ml')}</b></span>
            </div>
          ))}
        </div>
      )}
      {food.length > 0 && (
        <div className="macro-food-list">
          {food.map((e, i) => (
            <div className="macro-food-row" key={e.id || i}>
              <span className="macro-food-name">{e.name || t('food.meal')}<small className="muted">{e.p} / {e.f} / {e.c} {t('cal.gram')}{e.ts ? ' · ' + new Date(e.ts).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : ''}</small></span>
              <span className="macro-food-g"><b>{e.kcal} {t('cw.unit')}</b></span>
            </div>
          ))}
        </div>
      )}
      {food.length > 0 && <QualityCard foods={food} />}
      {!cur && !wOf(sel) && !loading && <p className="muted small">{t('diary.empty')}</p>}
      {recent.length > 1 && (
        <>
          <h3 className="h3">{t('weight.title')}</h3>
          <WeightChart data={recent} />
        </>
      )}
    </div>
  );
}
