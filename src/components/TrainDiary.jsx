import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import Switch from './Switch.jsx';
import WorkoutSheet from './WorkoutSheet.jsx';
import ZonePicker from './ZonePicker.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent } from '../lib/content.jsx';
import { dayStr } from '../lib/diary.js';
import { GROUPS } from '../lib/muscles.js';
import useScrollLock from '../lib/useScrollLock.js';
import useSheetDrag from '../lib/useSheetDrag.js';
import { EV, addDays, allDays, getEntries, updateEntry, volOfSets } from '../lib/workouts.js';
import { OTHER, ZONE_COLORS, matchZone, partsOf, rememberZones, zonesOf } from '../lib/zones.js';

const r1 = (n) => Math.round(n * 10) / 10;
const pad = (n) => String(n).padStart(2, '0');
const work = (sets) => (sets || []).filter((s) => !s.w);
const setTxt = (s, t) => (s.sec && !s.r ? `${s.sec} ${t('td.sec')}` : s.kg > 0 ? `${s.r}×${s.kg}` : `${s.r} ${t('td.rep')}`);
const secOnly = (sets) => work(sets).length > 0 && work(sets).every((s) => !(s.r > 0) && s.sec > 0);

// Нижнє вікно: зони вправи, що вже в записі (для «без зони» і щоб змінити)
function ZoneSheet({ ed, onClose, onSave, t }) {
  const open = !!ed;
  useScrollLock(open);
  const [ref, drag] = useSheetDrag(open, onClose);
  const [z, setZ] = useState([]);
  useEffect(() => { if (ed) setZ(ed.ids); }, [ed]);
  return createPortal(
    <div className={'sheet-root' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" ref={ref} role="dialog" aria-modal="true" style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}>
        <div className="sheet-head"><span className="sheet-grab" aria-hidden="true" /></div>
        <div className="sheet-body wk-sheet">
          <h2 className="h2">{t('td.editZones')}</h2>
          {ed && <p className="muted">{ed.name}</p>}
          {open && <ZonePicker value={z} onChange={setZ} />}
          <p className="muted small">{t('td.zoneEditHint')}</p>
          <div className="row">
            <button type="button" className="btn-ghost" onClick={onClose}>{t('sa.cancel')}</button>
            <button type="button" className="btn-primary" onClick={() => onSave(z)}>{t('td.save')}</button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

// «Щоденник тренувань»: календар, вправи дня, прогресія й зони. Лише власні записи на телефоні.
export default function TrainDiaryBody() {
  const { t, locale } = useI18n();
  const { exercise } = useContent();
  const [tick, setTick] = useState(0);
  useEffect(() => { const on = () => setTick((x) => x + 1); window.addEventListener(EV, on); return () => window.removeEventListener(EV, on); }, []);
  const today = dayStr();
  const now = new Date();
  const [view, setView] = useState('d');
  const [zf, setZf] = useState('');
  const [pf, setPf] = useState('');
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [sel, setSel] = useState(today);
  const [rec, setRec] = useState(false);
  const [ed, setEd] = useState(null);
  const [pick, setPick] = useState('');
  const [metric, setMetric] = useState('top');
  const [per, setPer] = useState('all');
  const [q, setQ] = useState('');
  const [zd, setZd] = useState(30);
  const [zm, setZm] = useState('s');

  // усі вправи всіх силових записів
  const recs = useMemo(() => {
    const out = [];
    allDays().forEach((day) => getEntries(day).forEach((e) => {
      if (e.kind === 's' && Array.isArray(e.ex)) e.ex.forEach((x, idx) => out.push({ day, eid: e.id, idx, x, z: zonesOf(x, exercise), own: !x.id }));
    }));
    return out;
  }, [tick, exercise]); // eslint-disable-line react-hooks/exhaustive-deps
  const fit = (r) => matchZone(r.z, zf, pf);
  const byDay = (d) => recs.filter((r) => r.day === d && fit(r));
  const pending = recs.filter((r) => r.z.none);

  const present = useMemo(() => {
    const s = new Set();
    recs.forEach((r) => r.z.groups.forEach((g) => s.add(g)));
    return [...GROUPS.map((g) => g.id), OTHER].filter((g) => s.has(g));
  }, [recs]);

  const label = (id) => (id === OTHER ? t('td.other') : t('muscle.' + id));
  const dayLabel = (d) => new Date(d + 'T12:00:00').toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const monthLabel = new Date(ym.y, ym.m, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  const wds = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: 'short' }));
  const first = (new Date(ym.y, ym.m, 1).getDay() + 6) % 7;
  const nDays = new Date(ym.y, ym.m + 1, 0).getDate();
  const atNow = ym.y === now.getFullYear() && ym.m === now.getMonth();
  const shift = (d) => { const x = new Date(ym.y, ym.m + d, 1); setYm({ y: x.getFullYear(), m: x.getMonth() }); };

  const saveZones = (z) => {
    const e = getEntries(ed.day).find((y) => y.id === ed.eid);
    if (e) {
      updateEntry(ed.day, ed.eid, { ex: e.ex.map((x, i) => (i === ed.idx ? { ...x, z } : x)) });
      rememberZones(ed.name, z);
    }
    setEd(null);
  };
  const openEd = (r) => setEd({ day: r.day, eid: r.eid, idx: r.idx, name: r.x.name, ids: r.z.ids });

  // ----- прогресія -----
  const names = useMemo(() => {
    const m = new Map();
    recs.filter(fit).forEach((r) => { const k = r.x.id || r.x.name.toLowerCase(); if (!m.has(k)) m.set(k, { k, name: r.x.name, own: r.own, groups: r.z.groups }); });
    return [...m.values()];
  }, [recs, zf, pf]); // eslint-disable-line react-hooks/exhaustive-deps
  const seriesOf = (k) => {
    const byD = new Map();
    recs.forEach((r) => { if ((r.x.id || r.x.name.toLowerCase()) === k) { byD.set(r.day, [...(byD.get(r.day) || []), ...work(r.x.sets)]); } });
    return [...byD.keys()].sort().map((day) => {
      const w = byD.get(day);
      return {
        day, sets: w,
        top: Math.max(0, ...w.map((s) => s.kg || 0)),
        e1: r1(Math.max(0, ...w.map((s) => (s.kg || 0) * (1 + (s.r || 0) / 30)))),
        vol: Math.round(w.reduce((a, s) => a + (s.r || 0) * (s.kg || 0), 0)),
        reps: Math.max(0, ...w.map((s) => s.r || 0)),
        sec: Math.max(0, ...w.map((s) => s.sec || 0))
      };
    });
  };
  const cut = per === 'all' ? '' : addDays(today, per === '4w' ? -28 : -92);
  const kindOf = (ser) => (ser.every((p) => p.sec > 0 && p.reps === 0) ? 'sec' : ser.every((p) => p.top === 0) ? 'reps' : null);
  const metricOf = (ser) => kindOf(ser) || metric;
  const cur = names.find((n) => n.k === pick) || names[0];

  // ----- зони (статистика) -----
  const zstat = useMemo(() => {
    const from = addDays(today, -(zd - 1));
    const c = {};
    recs.filter((r) => r.day >= from).forEach((r) => { const n = work(r.x.sets).length; r.z.groups.forEach((g) => { c[g] = (c[g] || 0) + n; }); });
    return c;
  }, [recs, zd, today]);

  // об'єм (повтори × кг) по зонах за період
  const zvol = useMemo(() => {
    const from = addDays(today, -(zd - 1));
    const c = {};
    recs.filter((r) => r.day >= from).forEach((r) => { const v = volOfSets(r.x.sets); if (v > 0) r.z.groups.forEach((g) => { c[g] = (c[g] || 0) + v; }); });
    return c;
  }, [recs, zd, today]);

  return (
    <div className="td">
      <div className="wk-tabs td-seg" role="tablist">
        {[['d', 'td.tabDays'], ['p', 'td.tabProg'], ['z', 'td.tabZones']].map(([k, key]) => (
          <button key={k} type="button" role="tab" aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{t(key)}</button>
        ))}
      </div>

      {view !== 'z' && recs.length > 0 && (
        <>
          <div className="chips td-zf">
            <button type="button" className={'chip' + (!zf ? ' active' : '')} onClick={() => { setZf(''); setPf(''); }}>{t('td.all')}</button>
            {present.map((g) => (
              <button key={g} type="button" className={'chip' + (zf === g ? ' active' : '')} onClick={() => { setZf(g); setPf(''); }}>
                <i className="zp-dot" style={{ background: ZONE_COLORS[g] }} />{label(g)}
              </button>
            ))}
          </div>
          {zf && partsOf(zf).length > 0 && (
            <div className="chips td-zf">
              {partsOf(zf).map((p) => <button key={p} type="button" className={'chip chip-sm' + (pf === p ? ' active' : '')} onClick={() => setPf(pf === p ? '' : p)}>{t('muscle.' + p)}</button>)}
            </div>
          )}
        </>
      )}

      {view === 'd' && (
        <>
          {pending.length > 0 && (
            <button type="button" className="td-pending" onClick={() => openEd(pending[pending.length - 1])}>
              {t('td.pending', { n: pending.length })}<span aria-hidden="true">›</span>
            </button>
          )}
          <section className="card stack">
            <div className="td-head">
              <button type="button" className="cw-round" aria-label="‹" onClick={() => shift(-1)}><Icon name="back" size={20} /></button>
              <h2 className="h2 td-month">{monthLabel}</h2>
              <button type="button" className="cw-round" aria-label="›" disabled={atNow} onClick={() => shift(1)}><span style={{ display: 'inline-flex', transform: 'rotate(180deg)' }}><Icon name="back" size={20} /></span></button>
            </div>
            <div className="td-grid">
              {wds.map((x) => <span key={x} className="td-wd">{x}</span>)}
              {Array.from({ length: first }, (_, i) => <span key={'e' + i} />)}
              {Array.from({ length: nDays }, (_, i) => {
                const k = `${ym.y}-${pad(ym.m + 1)}-${pad(i + 1)}`;
                const list = byDay(k);
                const sets = list.reduce((s, r) => s + work(r.x.sets).length, 0);
                const gs = [...new Set(list.flatMap((r) => r.z.groups))].slice(0, 3);
                const had = !zf ? false : recs.some((r) => r.day === k);
                return (
                  <button key={k} type="button" disabled={k > today} className={'td-day' + (k === sel ? ' sel' : '') + (k === today ? ' today' : '') + (had && !list.length ? ' dim' : '')} onClick={() => setSel(k)}>
                    <b>{i + 1}</b>
                    <span className={'td-bar' + (sets ? '' : ' e')} style={{ height: 3 + Math.min(sets, 18) * 1.1 }} />
                    <span className="td-dots">{gs.map((g) => <i key={g} style={{ background: ZONE_COLORS[g] }} />)}</span>
                  </button>
                );
              })}
            </div>
            <div className="td-legend"><span><i className="td-lb" />{t('td.legend')}</span><span><i className="td-ld" />{t('td.legendDots')}</span></div>
          </section>

          <section className="card stack">
            <h2 className="h2">{dayLabel(sel)}</h2>
            {(() => {
              const list = byDay(sel);
              const acts = getEntries(sel).filter((e) => e.kind === 'a');
              const sets = list.reduce((s, r) => s + work(r.x.sets).length, 0);
              const vol = list.reduce((s, r) => s + work(r.x.sets).reduce((a, b) => a + (b.r || 0) * (b.kg || 0), 0), 0);
              const repsAll = list.reduce((s, r) => s + work(r.x.sets).reduce((a, b) => a + (b.r || 0), 0), 0);
              return (
                <>
                  {list.length > 0 && (
                    <div className="td-sum">
                      <div><b>{list.length}</b><small>{t('td.exN')}</small></div>
                      <div><b>{sets}</b><small>{t('td.setsN')}</small></div>
                      <div><b>{vol ? Math.round(vol).toLocaleString(locale) : repsAll || '—'}</b><small>{vol ? t('td.vol') : t('td.repsN')}</small></div>
                    </div>
                  )}
                  {list.map((r) => {
                    const best = Math.max(0, ...work(r.x.sets).map((s) => s.kg || 0));
                    return (
                      <div key={r.eid + ':' + r.idx} className="td-ex">
                        <div className="td-ex-h"><b>{r.x.name}</b>{r.own && <span className="td-tag own">{t('td.own')}</span>}</div>
                        <div className="td-tags">
                          {r.z.none
                            ? <button type="button" className="td-tag warn" onClick={() => openEd(r)}>{t('td.noZone')} ✎</button>
                            : <>
                              {r.z.groups.map((g) => <button key={g} type="button" className="td-tag" style={{ color: ZONE_COLORS[g] }} onClick={() => openEd(r)}>{label(g)}</button>)}
                              {r.z.leaves.map((l) => <button key={l} type="button" className="td-tag" onClick={() => openEd(r)}>{t('muscle.' + l)}</button>)}
                            </>}
                        </div>
                        <div className="td-sets">
                          {r.x.sets.map((s, i) => (
                            <span key={i} className={'td-set' + (s.w ? ' w' : '') + (!s.w && best > 0 && s.kg === best ? ' pr' : '')}>
                              {s.w ? 'W ' : ''}{setTxt(s, t)}
                            </span>
                          ))}
                        </div>
                        {(() => {
                          const w = work(r.x.sets);
                          const v = w.reduce((a, b) => a + (b.r || 0) * (b.kg || 0), 0);
                          const reps = w.reduce((a, b) => a + (b.r || 0), 0);
                          if (v > 0) return <p className="muted small td-tot">{t('td.exVol', { n: Math.round(v).toLocaleString(locale) })}</p>;
                          return reps > 0 ? <p className="muted small td-tot">{t('td.exReps', { n: reps })}</p> : null;
                        })()}
                      </div>
                    );
                  })}
                  {acts.map((e) => (
                    <div key={e.id} className="td-ex"><div className="td-ex-h"><b>{e.name || t('td.act')}</b><span className="muted small">{e.min} {t('td.min')}</span></div></div>
                  ))}
                  {!list.length && !acts.length && <p className="muted">{zf && recs.some((r) => r.day === sel) ? t('td.noZoneDay') : t('td.noTrain')}</p>}
                  <button type="button" className="btn-ghost" onClick={() => setRec(true)}>+ {t('td.add')}</button>
                </>
              );
            })()}
          </section>
        </>
      )}

      {view === 'p' && (
        <>
          {!names.length ? <p className="muted">{t('td.noData')}</p> : (() => {
            const ser = seriesOf(cur.k).filter((p) => !cut || p.day >= cut);
            const m = metricOf(ser.length ? ser : [{ top: 1, reps: 1, sec: 0 }]);
            const vals = ser.map((p) => p[m]);
            const mx = Math.max(0, ...vals);
            const mn = Math.min(...vals);
            const W = 320, H = 150, P = 24, sp = mx - mn || 1;
            const pts = ser.map((p, i) => [P + (ser.length > 1 ? (i * (W - 2 * P)) / (ser.length - 1) : (W - 2 * P) / 2), H - P - ((p[m] - mn) / sp) * (H - 2 * P)]);
            const pr = vals.indexOf(mx);
            const unit = m === 'reps' ? t('td.rep') : m === 'sec' ? t('td.sec') : m === 'vol' ? '' : t('td.kg');
            return (
              <>
                <section className="card stack">
                  <div className="td-ex-h"><h2 className="h2">{cur.name}</h2>{cur.own && <span className="td-tag own">{t('td.own')}</span>}{ser.length > 0 && <span className="td-pr">{t('td.record', { v: `${r1(mx)} ${unit}`.trim() })}</span>}</div>
                  {!kindOf(ser) && (
                    <div className="wk-tabs td-seg">
                      {[['top', 'td.metricTop'], ['e1', 'td.metricE1'], ['vol', 'td.metricVol'], ['reps', 'td.metricReps']].map(([k, key]) => (
                        <button key={k} type="button" className={m === k ? 'on' : ''} onClick={() => setMetric(k)}>{t(key)}</button>
                      ))}
                    </div>
                  )}
                  <div className="wk-tabs td-seg">
                    {[['4w', 'td.p4w'], ['3m', 'td.p3m'], ['all', 'td.pAll']].map(([k, key]) => <button key={k} type="button" className={per === k ? 'on' : ''} onClick={() => setPer(k)}>{t(key)}</button>)}
                  </div>
                  <p className="muted small">{t('td.lbl' + m[0].toUpperCase() + m.slice(1))}</p>
                  {ser.length ? (
                    <svg viewBox={`0 0 ${W} ${H}`} className="td-chart" role="img" aria-label={cur.name}>
                      <path d={pts.map((q2, i) => (i ? 'L' : 'M') + q2[0].toFixed(1) + ' ' + q2[1].toFixed(1)).join(' ')} fill="none" stroke="var(--soft-fg)" strokeWidth="2.5" strokeLinejoin="round" opacity=".85" />
                      {pts.map((q2, i) => <circle key={i} cx={q2[0]} cy={q2[1]} r={i === pr ? 5 : 3} fill={i === pr ? 'var(--accent)' : 'var(--soft-fg)'} />)}
                      <text x={P} y={H - 4} fill="currentColor" opacity=".55" fontSize="10">{ser[0].day.slice(5)}</text>
                      <text x={W - P} y={H - 4} textAnchor="end" fill="currentColor" opacity=".55" fontSize="10">{ser[ser.length - 1].day.slice(5)}</text>
                    </svg>
                  ) : <p className="muted">{t('td.noData')}</p>}
                  <div className="td-hist">
                    {ser.slice(-5).reverse().map((p) => <div key={p.day} className="td-hrow"><span className="muted">{p.day.slice(5)}</span><span>{p.sets.map((s) => setTxt(s, t)).join('  ')}</span></div>)}
                  </div>
                </section>
                <input className="field" placeholder={t('td.search')} value={q} onChange={(e) => setQ(e.target.value)} />
                {names.filter((n) => !q.trim() || n.name.toLowerCase().includes(q.trim().toLowerCase())).map((n) => {
                  const s2 = seriesOf(n.k);
                  const mm = metricOf(s2);
                  const l = s2[s2.length - 1], f0 = s2[0], dl = r1(l[mm] - f0[mm]);
                  return (
                    <button key={n.k} type="button" className={'td-strip' + (n.k === cur.k ? ' on' : '')} onClick={() => setPick(n.k)}>
                      <span className="td-st"><b>{n.name}</b><small className="muted">{n.groups.map(label).join(' · ')} · {t('td.sessions', { n: s2.length })}</small></span>
                      <span className="td-sv"><b>{r1(l[mm])} {mm === 'reps' ? t('td.rep') : mm === 'sec' ? t('td.sec') : mm === 'vol' ? '' : t('td.kg')}</b><span className={dl >= 0 ? 'up' : 'dn'}>{dl >= 0 ? '▲' : '▼'} {Math.abs(dl)}</span></span>
                    </button>
                  );
                })}
              </>
            );
          })()}
        </>
      )}

      {view === 'z' && (
        <section className="card stack">
          <div className="wk-tabs td-seg">{[7, 30].map((d) => <button key={d} type="button" className={zd === d ? 'on' : ''} onClick={() => setZd(d)}>{t(d === 7 ? 'td.z7' : 'td.z30')}</button>)}</div>
          <div className="wk-tabs td-seg">{[['s', 'td.zmSets'], ['v', 'td.zmVol']].map(([k, key]) => <button key={k} type="button" className={zm === k ? 'on' : ''} onClick={() => setZm(k)}>{t(key)}</button>)}</div>
          <h2 className="h2">{t(zm === 'v' ? 'td.zonesTitleVol' : 'td.zonesTitle')}</h2>
          {(() => {
            const st = zm === 'v' ? zvol : zstat;
            const fmt = (n) => (zm === 'v' ? Math.round(n).toLocaleString(locale) : n);
            const ids = [...GROUPS.map((g) => g.id), OTHER].filter((g) => st[g]);
            if (!ids.length) return <p className="muted">{t('td.noData')}</p>;
            const mx = Math.max(...ids.map((g) => st[g]));
            const core = ids.filter((g) => g !== OTHER);
            const lag = core.length > 1 ? core.reduce((a, g) => (st[g] < st[a] ? g : a), core[0]) : '';
            const top = core.length ? core.reduce((a, g) => (st[g] > st[a] ? g : a), core[0]) : '';
            return (
              <>
                {ids.map((g) => (
                  <div key={g} className={'td-zbar' + (zm === 'v' ? ' v' : '')}><span>{label(g)}</span><div className="td-tr"><i style={{ width: (st[g] / mx) * 100 + '%', background: ZONE_COLORS[g] }} /></div><b>{fmt(st[g])}</b></div>
                ))}
                {lag && st[lag] * 2 < st[top] && <p className="td-lag">{t('td.lag', { a: label(lag), n: fmt(st[lag]), b: label(top), m: fmt(st[top]) })}</p>}
                <p className="muted small">{t(zm === 'v' ? 'td.zonesNoteVol' : 'td.zonesNote')}</p>
              </>
            );
          })()}
        </section>
      )}

      <WorkoutSheet open={rec} onClose={() => setRec(false)} day={sel} tab0="s" />
      <ZoneSheet ed={ed} onClose={() => setEd(null)} onSave={saveZones} t={t} />
    </div>
  );
}
