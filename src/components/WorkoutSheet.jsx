import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import Icon from './Icon.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { useContent, useL } from '../lib/content.jsx';
import useScrollLock from '../lib/useScrollLock.js';
import useSheetDrag from '../lib/useSheetDrag.js';
import { dayStr } from '../lib/diary.js';
import { readLife } from '../lib/calories.js';
import { useSchedule, slotsOn } from '../lib/schedule.js';
import { addEntry, credited, lastSetOf, recentNames, setSteps, todaySteps, useTraining } from '../lib/workouts.js';

// Мій рівень у груповому занятті (запам'ятовується для кожного класу): веду (0 ккал: уже в денній нормі), легко, як у класі, важко
const LV = { teach: 0, light: 2.5, hard: 6 };
const LV_KEY = 'grp:lvl';
const readLv = () => { try { return JSON.parse(localStorage.getItem(LV_KEY)) || {}; } catch { return {}; } };
const PRESETS = ['bike', 'walk', 'run', 'swim', 'badminton', 'dance'];
const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };

// «Записати тренування»: силові (кілька вправ, у кожної свої підходи) або активність + кроки.
export default function WorkoutSheet({ open, onClose, day = dayStr() }) {
  const { t } = useI18n();
  const L = useL();
  const { user, isAdmin } = useAuth();
  const { rpeOn } = useTraining(user);
  const { exercises, exerciseOpen, sections, sectionOpen, openCount } = useContent();
  const nav = useNavigate();
  const loc = useLocation();
  const [chooser, setChooser] = useState(false);
  useScrollLock(open);
  const [sheetRef, drag] = useSheetDrag(open, onClose);
  const [tab, setTab] = useState('s');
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
    setTab('s'); setExs([]); setAdding(false); setQ(''); setOwn(''); setRpe(0); setAn(''); setMin(''); setInten('m'); setChooser(false);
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
    const s = todaySteps();
    setStepsV(s ? String(s) : '');
  }, [open]);
  // Групові заняття з розкладу: свої (учень) або всі (тренер/адмін), сьогодні й учора
  const sch = useSchedule();
  const [, bump] = useState(0);
  const groups = useMemo(() => {
    if (!open) return [];
    const base = (isAdmin ? sch.slots : sch.slots.filter((x) => sch.mine.some((m) => m.id === x.id))).filter((x) => !x.personal);
    const out = [];
    [0, -1].forEach((n) => {
      const d = new Date();
      d.setDate(d.getDate() + n);
      const dd = dayStr(d);
      slotsOn(base, d).forEach((sl) => {
        const cls = sch.classes.find((c) => c.id === sl.class_id);
        const st = sch.studios.find((c) => c.id === sl.studio_id);
        out.push({ ck: sl.class_id || sl.title || sl.id, key: `${sl.id}:${dd}`, day: dd, today: n === 0, time: sl.start_time, name: (cls && cls.name) || sl.title || (st && st.name) || t('wk.tabG'), min: Number(sl.duration_min) || 60, met: Number(sl.met) || (cls && Number(cls.met)) || (cls && cls.intensity === 'h' ? 6 : cls && cls.intensity === 'm' ? 3 : 4) });
      });
    });
    return out;
  }, [open, sch.slots, sch.mine, sch.classes, sch.studios, isAdmin, t]);
  const [lv, setLv] = useState(readLv);
  const pickLv = (ck, v) => {
    const n = { ...lv, [ck]: v };
    setLv(n);
    try { localStorage.setItem(LV_KEY, JSON.stringify(n)); } catch { /* ignore */ }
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
    setExs((l) => [...l.map((x) => ({ ...x, open: false })), { key: Math.random().toString(36).slice(2), id: id || undefined, name: name.trim(), open: true, sets: [{ r: last ? String(last.r) : '10', kg: last && last.kg ? String(last.kg) : '', w: false }] }]);
    setAdding(false); setQ(''); setOwn('');
  };
  const openSection = (id) => {
    try { sessionStorage.setItem('wk:pick', JSON.stringify({ exs, rpe, ret: loc.pathname + loc.search })); } catch { /* ignore */ }
    onClose();
    nav(`/section/${id}?pick=1`);
  };
  const pickSecs = (sections || []).filter((x) => x.kind === 'exercises' && (sectionOpen(x.id) || openCount(x.id) > 0));
  const patchEx = (key, fn) => setExs((l) => l.map((x) => (x.key === key ? fn(x) : x)));
  const patchSet = (key, i, p) => patchEx(key, (x) => ({ ...x, sets: x.sets.map((s, j) => (j === i ? { ...s, ...p } : s)) }));
  const addSet = (key) => patchEx(key, (x) => ({ ...x, sets: [...x.sets, { ...(x.sets[x.sets.length - 1] || { r: '10', kg: '' }), w: false }] }));
  const delSet = (key, i) => patchEx(key, (x) => ({ ...x, sets: x.sets.filter((_, j) => j !== i) }));

  const work = (x) => x.sets.filter((s) => !s.w).length;
  const baseSteps = Number(readLife().set.base_steps) || 0;
  const overSteps = Math.max(0, num(steps) - baseSteps);
  const okS = exs.some((x) => work(x) > 0);
  const okA = (an.trim() && num(min) > 0) || (num(steps) > 0 && num(steps) !== todaySteps());
  const save = () => {
    if (tab === 's') {
      if (!okS) return;
      addEntry(day, {
        kind: 's',
        ex: exs.filter((x) => x.sets.length).map((x) => ({ ...(x.id ? { id: x.id } : {}), name: x.name, sets: x.sets.map((s) => ({ r: Math.round(num(s.r)), kg: num(s.kg), ...(s.w ? { w: 1 } : {}) })) })),
        ...(rpeOn && rpe ? { rpe } : {})
      });
    } else {
      if (!okA) return;
      if (an.trim() && num(min) > 0) addEntry(day, { kind: 'a', name: an.trim(), min: Math.round(num(min)), int: inten });
      if (num(steps) !== todaySteps()) setSteps(dayStr(), num(steps));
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
          <div className="wk-tabs" role="tablist">
            {['s', 'a', 'g'].map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t(k === 's' ? 'wk.tabS' : k === 'a' ? 'wk.tabA' : 'wk.tabG')}</button>
            ))}
          </div>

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
                      {pickSecs.map((s) => (
                        <button type="button" key={s.id} className="wk-pick" onClick={() => openSection(s.id)}>{L(s.title)}</button>
                      ))}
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
              <b>{t('wk.stepsToday')}</b>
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
                    <span><b>{g.name}</b><small className="muted"> · {g.today ? t('wk.today') : t('wk.yesterday')} {g.time}</small></span>
                    {!done && (
                      <div className="chips" role="group" aria-label={t('wk.myLevel')}>
                        {[['teach', 'wk.lvTeach'], ['light', 'wk.lvLight'], ['def', 'wk.lvDef'], ['hard', 'wk.lvHard']].map(([k, lb]) => (
                          <button key={k} type="button" className={'chip' + ((lv[g.ck] || 'def') === k ? ' active' : '')} aria-pressed={(lv[g.ck] || 'def') === k} onClick={() => pickLv(g.ck, k)}>{t(lb)}</button>
                        ))}
                      </div>
                    )}
                    <button type="button" className="btn-ghost btn-small" disabled={done} onClick={() => addGroup(g)}>{done ? '✓ ' + t('wk.added') : '+ ' + t('wk.addGroup')}</button>
                  </div>
                );
              })}
            </>
          )}
          {tab !== 'g' && <button type="button" className="btn-primary fd-add" disabled={tab === 's' ? !okS : !okA} onClick={save}>{t('wk.save')}</button>}
        </div>
      </div>
    </div>,
    document.body
  );
}
