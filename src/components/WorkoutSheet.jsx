import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import PlanPicker from '../admin/PlanPicker.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL } from '../lib/content.jsx';
import useScrollLock from '../lib/useScrollLock.js';
import useSheetDrag from '../lib/useSheetDrag.js';
import { dayStr } from '../lib/diary.js';
import { readLife } from '../lib/calories.js';
import { useSchedule, slotsOn } from '../lib/schedule.js';
import ZonePicker from './ZonePicker.jsx';
import { memZones, rememberZones, zonesOf } from '../lib/zones.js';
import { addEntry, credited, getEntries, updateEntry, removeEntry, lastSetOf, recentNames, setSteps, useTraining } from '../lib/workouts.js';

// Мій рівень у груповому занятті (запам'ятовується для кожного класу): веду (0 ккал: уже в денній нормі), легко, як у класі, важко
const LV = { teach: 0, light: 2.5, hard: 6 };
const LV_KEY = 'grp:lvl';
const readLv = () => { try { return JSON.parse(localStorage.getItem(LV_KEY)) || {}; } catch { return {}; } };
// Власні заняття учня (інша студія): запам'ятовуємо, щоб повторне додавалось одним тапом
const OWN_KEY = 'grp:own';
const readOwn = () => { try { return JSON.parse(localStorage.getItem(OWN_KEY)) || []; } catch { return []; } };
const PRESETS = ['bike', 'walk', 'run', 'swim', 'badminton', 'dance'];
const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };

// «Записати тренування»: силові (кілька вправ, у кожної свої підходи) або активність + кроки.
export default function WorkoutSheet({ open, onClose, day = dayStr(), tab0 = '', only = '' }) {
  const { t, locale } = useI18n();
  const L = useL();
  const { user, isAdmin } = useAuth();
  const past = day !== dayStr();
  const dayTxt = new Date(day + 'T12:00:00').toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const stepsOfDay = () => { const k = getEntries(day).filter((e) => e.kind === 'k'); return k.length ? Number(k[k.length - 1].n) || 0 : 0; };
  const { rpeOn } = useTraining(user);
  const { exercises, exerciseOpen, sections, sectionOpen, openCount, exercise: exerciseById } = useContent();
  const [chooser, setChooser] = useState(false);
  useScrollLock(open);
  const [sheetRef, drag] = useSheetDrag(open, onClose);
  const [tab, setTab] = useState(tab0 || 's');
  useEffect(() => { if (open && tab0) setTab(tab0); }, [open, tab0]);
  const [exs, setExs] = useState([]); // {key,id?,name,open,sets:[{r,kg,w}]}
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [own, setOwn] = useState('');
  const [rpe, setRpe] = useState(0);
  const [an, setAn] = useState('');
  const [min, setMin] = useState('');
  const [inten, setInten] = useState('m');
  const [steps, setStepsV] = useState('');
  useEffect(() => {
    if (!open) return;
    setTab(tab0 || 's'); setExs([]); setAdding(false); setQ(''); setOwn(''); setRpe(0); setAn(''); setMin(''); setInten('m'); setChooser(false);
    // Повернулись із розділу з обраною вправою: відновлюємо чернетку й додаємо вправу
    try {
      const p = JSON.parse(sessionStorage.getItem('wk:pick') || 'null');
      sessionStorage.removeItem('wk:pick');
      if (p && p.add && Array.isArray(p.exs)) {
        const last = lastSetOf(p.add.name, p.add.id);
        setExs([...p.exs.map((x) => ({ ...x, open: false })), { key: Math.random().toString(36).slice(2), id: p.add.id, name: p.add.name, open: true, sets: [{ r: last ? String(last.r) : '10', kg: last && last.kg ? String(last.kg) : '', w: false }] }]);
        if (p.rpe) setRpe(p.rpe);
      }
    } catch { /* без сховища чернетки немає */ }
    const s = stepsOfDay();
    setStepsV(s ? String(s) : '');
  }, [open, day]); // eslint-disable-line react-hooks/exhaustive-deps
  // Групові заняття з розкладу: свої (учень) або всі (тренер/адмін), сьогодні й учора
  const sch = useSchedule();
  const [, bump] = useState(0);
  const [ownCls, setOwnCls] = useState(readOwn);
  const groups = useMemo(() => {
    if (!open) return [];
    const base = (isAdmin ? sch.slots : sch.slots.filter((x) => sch.mine.some((m) => m.id === x.id))).filter((x) => !x.personal || x.kind === 'class');
    const out = [];
    (past ? [0] : [0, -1]).forEach((n) => {
      const d = past ? new Date(day + 'T12:00:00') : new Date();
      if (!past) d.setDate(d.getDate() + n);
      const dd = dayStr(d);
      slotsOn(base, d).forEach((sl) => {
        const cls = sch.classes.find((c) => c.id === sl.class_id);
        const st = sch.studios.find((c) => c.id === sl.studio_id);
        out.push({ ck: sl.class_id || sl.title || sl.id, key: `${sl.id}:${dd}`, day: dd, today: !past && n === 0, past, time: sl.start_time, name: (cls && cls.name) || sl.title || (st && st.name) || t('wk.tabG'), min: Number(sl.duration_min) || 60, met: Number(sl.met) || (cls && Number(cls.met)) || (cls && cls.intensity === 'h' ? 6 : cls && cls.intensity === 'm' ? 3 : 4) });
      });
    });
    // власні заняття (інша студія): завжди на сьогодні
    ownCls.forEach((o) => {
      const dd = day;
      out.push({ ck: 'own:' + o.id, key: `own:${o.id}:${dd}`, day: dd, today: !past, past, time: '', name: o.name, min: o.min, met: o.met, own: o.id });
    });
    return out;
  }, [open, day, past, sch.slots, sch.mine, sch.classes, sch.studios, isAdmin, t, ownCls]);
  const [lv, setLv] = useState(readLv);
  // Рівень можна змінити й після запису: калорії цього запису перераховуються
  const pickLv = (g, v) => {
    const n = { ...lv, [g.ck]: v };
    setLv(n);
    try { localStorage.setItem(LV_KEY, JSON.stringify(n)); } catch { /* ignore */ }
    const e = getEntries(g.day).find((x) => x.key === g.key);
    if (e) { updateEntry(g.day, e.id, { met: v in LV ? LV[v] : g.met }); bump((x) => x + 1); }
  };
  const [ownOpen, setOwnOpen] = useState(false);
  const [oName, setOName] = useState('');
  const [oMin, setOMin] = useState('60');
  const [oMet, setOMet] = useState('');
  const saveOwn = () => {
    const name = oName.trim();
    const min = Math.max(5, Math.round(num(oMin)) || 60);
    const mv = num(oMet);
    const met = mv >= 1 && mv <= 15 ? Math.round(mv * 10) / 10 : 4;
    if (!name) return;
    const id = Math.random().toString(36).slice(2, 8);
    const list = [...ownCls.filter((x) => x.name.toLowerCase() !== name.toLowerCase()), { id, name, min, met }].slice(-8);
    try { localStorage.setItem(OWN_KEY, JSON.stringify(list)); } catch { /* ignore */ }
    setOwnCls(list);
    const dd = dayStr();
    addEntry(dd, { kind: 'a', name, min, met, key: `own:${id}:${dd}`, src: 'group' });
    setOName(''); setOMet(''); setOwnOpen(false);
    bump((x) => x + 1);
  };
  const delOwn = (g) => {
    const e = getEntries(g.day).find((x) => x.key === g.key);
    if (e) removeEntry(g.day, e.id);
    const list = ownCls.filter((x) => x.id !== g.own);
    try { localStorage.setItem(OWN_KEY, JSON.stringify(list)); } catch { /* ignore */ }
    setOwnCls(list);
  };
  const metOf = (g) => (lv[g.ck] in LV ? LV[lv[g.ck]] : g.met);
  const addGroup = (g) => {
    if (credited(g.day, g.key)) return;
    // активність: хвилини заняття й MET класу (калорії); автоматичного питання про крепатуру для групових немає (тренер питає сам)
    addEntry(g.day, { kind: 'a', name: g.name, min: g.min, met: metOf(g), key: g.key, src: 'group' });
    bump((x) => x + 1);
  };
  const lib = useMemo(() => exercises.filter((e) => exerciseOpen(e)), [exercises, exerciseOpen]);
  const found = q.trim() ? lib.filter((e) => (L(e.title) || '').toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8) : [];
  const recent = useMemo(() => (open ? recentNames('s') : []), [open]);
  const recentA = useMemo(() => (open ? recentNames('a') : []), [open]);

  const addEx = (name, id) => {
    if (!name.trim()) return;
    const last = lastSetOf(name, id);
    setExs((l) => [...l.map((x) => ({ ...x, open: false })), { key: Math.random().toString(36).slice(2), id: id || undefined, name: name.trim(), z: id ? undefined : memZones(name), open: true, sets: [{ r: last ? String(last.r) : '10', kg: last && last.kg ? String(last.kg) : '', w: false }] }]);
    setAdding(false); setQ(''); setOwn('');
  };
  const patchEx = (key, fn) => setExs((l) => l.map((x) => (x.key === key ? fn(x) : x)));
  const patchSet = (key, i, p) => patchEx(key, (x) => ({ ...x, sets: x.sets.map((s, j) => (j === i ? { ...s, ...p } : s)) }));
  const addSet = (key) => patchEx(key, (x) => ({ ...x, sets: [...x.sets, { ...(x.sets[x.sets.length - 1] || { r: '10', kg: '' }), w: false }] }));
  const delSet = (key, i) => patchEx(key, (x) => ({ ...x, sets: x.sets.filter((_, j) => j !== i) }));

  const work = (x) => x.sets.filter((s) => !s.w).length;
  const baseSteps = Number(readLife().set.base_steps) || 0;
  const overSteps = Math.max(0, num(steps) - baseSteps);
  const okS = exs.some((x) => work(x) > 0);
  const okA = (an.trim() && num(min) > 0) || (num(steps) > 0 && num(steps) !== stepsOfDay());
  const save = () => {
    if (tab === 's') {
      if (!okS) return;
      exs.forEach((x) => { if (!x.id) rememberZones(x.name, x.z || []); });
      addEntry(day, {
        kind: 's',
        ex: exs.filter((x) => x.sets.length).map((x) => ({ ...(x.id ? { id: x.id } : {}), ...(!x.id && x.z && x.z.length ? { z: x.z } : {}), name: x.name, sets: x.sets.map((s) => ({ r: Math.round(num(s.r)), kg: num(s.kg), ...(s.w ? { w: 1 } : {}) })) })),
        ...(rpeOn && rpe ? { rpe } : {})
      });
    } else {
      if (!okA) return;
      if (an.trim() && num(min) > 0) addEntry(day, { kind: 'a', name: an.trim(), min: Math.round(num(min)), int: inten });
      if (num(steps) !== stepsOfDay()) setSteps(day, num(steps));
    }
    onClose();
  };

  return createPortal(
    <div className={'sheet-root' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={t('wk.newRecord')} style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}>
        <div className="sheet-head"><span className="sheet-grab" aria-hidden="true" /></div>
        <div className="sheet-body macro-food wk-sheet">
          <h2 className="h2">{t('wk.newRecord')}</h2>
          {past && <p className="wk-back">🗓 {t('wk.backdate', { d: dayTxt })}</p>}
          {!only && (
          <div className="wk-tabs" role="tablist">
            {['s', 'a', 'g'].map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t(k === 's' ? 'wk.tabS' : k === 'a' ? 'wk.tabA' : 'wk.tabG')}</button>
            ))}
          </div>
          )}

          {tab === 's' && (
            <>
              {exs.map((x) => (
                <div key={x.key} className="wk-ex">
                  <button type="button" className="wk-ex-head" aria-expanded={x.open} onClick={() => patchEx(x.key, (y) => ({ ...y, open: !y.open }))}>
                    <b>{x.name}</b>
                    <span className="muted small">{work(x)} {t('wk.sets')}</span>
                    <span className="fold-chev" aria-hidden="true"><Icon name="chevron" size={18} /></span>
                  </button>
                  {x.open && (
                    <div className="wk-sets">
                      {x.id ? (() => {
                        const z = zonesOf(x, exerciseById);
                        return z.none ? null : <p className="muted small wk-zone">{t('td.zonesAuto')}: <b>{z.ids.map((i) => t('muscle.' + i)).join(' · ')}</b></p>;
                      })() : (
                        <div className="wk-zone stack">
                          <span className="muted small">{t('td.zonesOwn')}</span>
                          <ZonePicker value={x.z || []} onChange={(z) => patchEx(x.key, (y) => ({ ...y, z }))} />
                        </div>
                      )}
                      {x.sets.map((s, i) => (
                        <div key={i} className={'wk-set' + (s.w ? ' warm' : '')}>
                          <span className="small">{s.w ? t('wk.warm') : t('wk.set', { n: x.sets.slice(0, i + 1).filter((y) => !y.w).length })}</span>
                          <input type="number" inputMode="numeric" min="0" value={s.r} aria-label={t('wk.reps')} onChange={(e) => patchSet(x.key, i, { r: e.target.value })} onFocus={(e) => e.target.select()} />
                          <span className="muted small">{t('wk.reps')}</span>
                          <input type="number" inputMode="decimal" min="0" value={s.kg} placeholder="0" aria-label={t('wk.kg')} onChange={(e) => patchSet(x.key, i, { kg: e.target.value })} onFocus={(e) => e.target.select()} />
                          <span className="muted small">{t('wk.kg')}</span>
                          <button type="button" className={'wk-w' + (s.w ? ' on' : '')} aria-pressed={!!s.w} title={t('wk.warm')} onClick={() => patchSet(x.key, i, { w: !s.w })}>W</button>
                          <button type="button" className="wk-x" aria-label={t('sa.delete')} onClick={() => delSet(x.key, i)}>✕</button>
                        </div>
                      ))}
                      <div className="row">
                        <button type="button" className="btn-ghost btn-small" onClick={() => addSet(x.key)}>+ {t('wk.addSet')}</button>
                        <button type="button" className="btn-ghost btn-small" onClick={() => setExs((l) => l.filter((y) => y.key !== x.key))}>{t('sa.delete')}</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {adding ? (
                <div className="wk-add stack">
                  {!chooser ? (
                    <button type="button" className="btn-ghost" onClick={() => setChooser(true)}>{t('wk.fromAppBtn')}</button>
                  ) : (
                    <>
                      <span className="muted small">{t('wk.pickSection')}</span>
                      <PlanPicker hideEmpty onPick={(e) => { addEx(L(e.title) || e.id, e.id); setChooser(false); }} canSection={(x) => isAdmin || sectionOpen(x.id) || openCount(x.id) > 0} canExercise={(e) => exerciseOpen(e)} />
                    </>
                  )}
                  <div className="row">
                    <input className="fd-name" placeholder={t('wk.exName')} maxLength={80} value={own} onChange={(e) => setOwn(e.target.value)} />
                    <button type="button" className="btn-ghost" disabled={!own.trim()} onClick={() => addEx(own)}>{t('wk.ownEx')}</button>
                  </div>
                  {recent.length > 0 && <div className="chips">{recent.map((n) => <button key={n} type="button" className="chip" onClick={() => addEx(n)}>{n}</button>)}</div>}
                </div>
              ) : (
                <button type="button" className="btn-ghost" onClick={() => setAdding(true)}>+ {t('wk.addEx')}</button>
              )}
              {rpeOn && (
                <div className="wk-rpe">
                  <b>{t('wk.fatigueTitle')}</b>
                  <span className="muted small">{t('wk.fatigueHint')}</span>
                  <div className="wk-rpe-row">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                      <button key={n} type="button" className={rpe === n ? 'on' : ''} aria-pressed={rpe === n} onClick={() => setRpe(rpe === n ? 0 : n)}>{n}</button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'a' && (
            <>
              <input className="fd-name" placeholder={t('wk.actName')} maxLength={60} value={an} onChange={(e) => setAn(e.target.value)} />
              <div className="chips">
                {PRESETS.map((p) => <button key={p} type="button" className={'chip' + (an === t('wk.p.' + p) ? ' active' : '')} onClick={() => setAn(t('wk.p.' + p))}>{t('wk.p.' + p)}</button>)}
                {recentA.filter((n) => !PRESETS.some((p) => t('wk.p.' + p) === n)).map((n) => <button key={n} type="button" className={'chip' + (an === n ? ' active' : '')} onClick={() => setAn(n)}>{n}</button>)}
              </div>
              <label className="drink-amt"><input type="number" inputMode="numeric" min="0" max="600" value={min} onChange={(e) => setMin(e.target.value)} onFocus={(e) => e.target.select()} /><span>{t('wk.min')}</span></label>
              <div className="chips">
                <button type="button" className={'chip' + (inten === 'm' ? ' active' : '')} onClick={() => setInten('m')}>{t('wk.intM')}</button>
                <button type="button" className={'chip' + (inten === 'h' ? ' active' : '')} onClick={() => setInten('h')}>{t('wk.intH')}</button>
              </div>
              <b>{past ? t('wk.stepsDay') : t('wk.stepsToday')}</b>
              <label className="drink-amt"><input type="number" inputMode="numeric" min="0" max="100000" value={steps} placeholder="0" onChange={(e) => setStepsV(e.target.value)} onFocus={(e) => e.target.select()} /></label>
              {baseSteps > 0 && <span className="muted small">{t('wk.stepsBase', { b: baseSteps.toLocaleString(), n: Math.round(overSteps).toLocaleString() })}</span>}
            </>
          )}
          {tab === 'g' && (
            <>
              <p className="muted small">{t('wk.groupHint')}</p>
              {groups.length === 0 && <p className="muted">{t('wk.groupNone')}</p>}
              {groups.map((g) => {
                const done = credited(g.day, g.key);
                return (
                  <div key={g.key} className={'wk-pick' + (done ? ' on' : '')} style={{ display: 'grid', gap: 8 }}>
                    <span><b>{g.name}</b><small className="muted"> · {g.own ? `${g.min} ${t('wk.min')} · MET ${g.met}` : `${g.past ? dayTxt : g.today ? t('wk.today') : t('wk.yesterday')} ${g.time}`}</small></span>
                    <div className="chips" role="group" aria-label={t('wk.myLevel')}>
                      {[['teach', 'wk.lvTeach'], ['light', 'wk.lvLight'], ['def', 'wk.lvDef'], ['hard', 'wk.lvHard']].map(([k, lb]) => (
                        <button key={k} type="button" className={'chip' + ((lv[g.ck] || 'def') === k ? ' active' : '')} aria-pressed={(lv[g.ck] || 'def') === k} onClick={() => pickLv(g, k)}>{t(lb)}</button>
                      ))}
                    </div>
                    <div className="row">
                      <button type="button" className="btn-ghost btn-small" disabled={done} onClick={() => addGroup(g)}>{done ? '✓ ' + t('wk.added') : '+ ' + t('wk.addGroup')}</button>
                      {g.own && <button type="button" className="btn-ghost btn-small" onClick={() => delOwn(g)}>{t('sa.delete')}</button>}
                    </div>
                  </div>
                );
              })}
              {ownOpen ? (
                <div className="wk-add stack">
                  <input className="fd-name" placeholder={t('sa.className')} maxLength={120} value={oName} onChange={(e) => setOName(e.target.value)} />
                  <div className="row">
                    <label className="drink-amt"><input type="number" inputMode="numeric" min="5" max="600" value={oMin} onChange={(e) => setOMin(e.target.value)} onFocus={(e) => e.target.select()} /><span>{t('wk.min')}</span></label>
                    <label className="drink-amt"><input inputMode="decimal" value={oMet} placeholder="4" onChange={(e) => setOMet(e.target.value.replace(/[^\d.,]/g, '').slice(0, 4))} /><span>MET</span></label>
                  </div>
                  <p className="muted small">{t('wk.metHelp')}</p>
                  <button type="button" className="btn-primary" disabled={!oName.trim()} onClick={saveOwn}>{t('wk.ownAdd')}</button>
                </div>
              ) : (
                <button type="button" className="btn-ghost" onClick={() => setOwnOpen(true)}>+ {t('wk.ownClass')}</button>
              )}
            </>
          )}
          {tab !== 'g' && <button type="button" className="btn-primary fd-add" disabled={tab === 's' ? !okS : !okA} onClick={save}>{t('wk.save')}</button>}
        </div>
      </div>
    </div>,
    document.body
  );
}
