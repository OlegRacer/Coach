import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { useAuth } from '../auth/index.jsx';
import { useI18n } from '../i18n/index.jsx';
import { supabase } from '../lib/supabase.js';
import { LEVELS, bmr, bodyOf, complete } from '../lib/calories.js';
import { calculateDailyWater } from '../lib/water.js';
import DrinkSheet from './DrinkSheet.jsx';
import { START_CHOICES, readPlan, writePlan, rampGoal, dayStr } from '../lib/waterPlan.js';

const SIZES = [100, 150, 200, 250, 300, 350, 400, 500, 600, 750, 1000];
const dayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const lsGet = (k, d) => {
  try {
    const v = localStorage.getItem(k);
    return v === null ? d : v;
  } catch {
    return d;
  }
};
const lsSet = (k, v) => {
  try {
    localStorage.setItem(k, String(v));
  } catch {
    /* ignore */
  }
};

const EKEY = 'water:entries';
const readEntries = () => {
  try {
    const a = JSON.parse(localStorage.getItem(EKEY));
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
};
const uid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'e' + Date.now() + Math.random().toString(16).slice(2));

// Велика плитка «Вода»: скільки випито за сьогодні. Норма — чиста питна вода з calculateDailyWater (вага, вік, активність, калорійність), інакше 2000 мл.
export default function WaterWidget() {
  const { t, locale } = useI18n();
  const { user, details } = useAuth();
  const [day, setDay] = useState(dayKey());
  const [ml, setMl] = useState(() => Number(lsGet('water:' + dayKey(), 0)) || 0);
  const [glass, setGlass] = useState(() => Number(lsGet('water-glass', 250)) || 250);
  const [picker, setPicker] = useState(false);
  const [drinks, setDrinks] = useState(false);
  const [entries, setEntries] = useState(() => readEntries());
  const hold = useRef(0);
  const held = useRef(false);
  const timer = useRef(0);

  const body = bodyOf(details);
  const w = body.weight;
  const lvId = (details && details.cal_level) || lsGet('cal-level', '');
  const lv = LEVELS.find((l) => l.id === lvId);
  let target = 2000;
  const age = body.year ? new Date().getFullYear() - body.year : 30;
  if (w) {
    try {
      const r = calculateDailyWater({
        weightKg: w,
        age,
        tdee: complete(body) && lv ? Math.round(bmr(body) * lv.k) : null,
        activity: lv ? lv.id : 'moderate'
      });
      target = Math.min(4000, Math.max(1500, r.plainWaterMl));
    } catch {
      target = 2000;
    }
  }
  // розгін: для тих, хто п'є мало, норма зростає поступово до цілі
  const [plan, setPlan] = useState(readPlan);
  const ramp = rampGoal(target, plan, age);
  const goal = ramp.goal;

  // новий день (застосунок був відкритий уночі) і підхоплення значення з акаунта
  useEffect(() => {
    const on = () => setDay(dayKey());
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  useEffect(() => {
    setMl(Number(lsGet('water:' + day, 0)) || 0);
    if (!user) return undefined;
    let off = false;
    supabase.from('water_log').select('ml').eq('user_id', user.id).eq('day', day).maybeSingle().then(({ data }) => {
      if (!off && data && Number.isFinite(data.ml)) {
        setMl(data.ml);
        lsSet('water:' + day, data.ml);
      }
    }, () => {});
    supabase.auth.getSession().then(({ data }) => {
      const m = data && data.session && data.session.user && data.session.user.user_metadata;
      if (!off && m && SIZES.includes(m.water_glass)) setGlass(m.water_glass);
      if (!off && m && m.water_plan && !readPlan() && Number.isFinite(m.water_plan.start)) { writePlan(m.water_plan); setPlan(m.water_plan); }
    });
    return () => { off = true; };
  }, [user, day]);

  const save = useCallback((v) => {
    lsSet('water:' + day, v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (user) supabase.from('water_log').upsert({ user_id: user.id, day, ml: v, updated_at: new Date().toISOString() }).then(() => {}, () => {});
    }, 500);
  }, [user, day]);
  const persistEntries = (list) => {
    setEntries(list);
    try {
      localStorage.setItem(EKEY, JSON.stringify(list));
    } catch {
      /* ignore */
    }
  };
  // додаємо/віднімаємо воду й записуємо в журнал (зберігається рік)
  const change = (d, drink = 'water', raw = Math.abs(d)) => {
    const v = Math.max(0, Math.min(10000, ml + d));
    const real = v - ml;
    setMl(v);
    save(v);
    if (!real) return;
    const e = { id: uid(), day, ts: new Date().toISOString(), drink, raw_ml: raw, ml: real };
    persistEntries([...entries, e]);
    if (user) supabase.from('water_entries').insert({ ...e, user_id: user.id }).then(() => {}, () => {});
  };
  const removeEntry = (e) => {
    const v = Math.max(0, Math.min(10000, ml - e.ml));
    setMl(v);
    save(v);
    persistEntries(entries.filter((x) => x.id !== e.id));
    if (user) supabase.from('water_entries').delete().eq('id', e.id).then(() => {}, () => {});
  };
  // довге натискання на «+» → вибір напою
  const startHold = () => {
    held.current = false;
    clearTimeout(hold.current);
    hold.current = setTimeout(() => { held.current = true; setDrinks(true); }, 450);
  };
  const endHold = () => clearTimeout(hold.current);
  const todayEntries = entries.filter((e) => e.day === day).slice().reverse();
  // журнал зберігаємо рік: старіше автоматично видаляється (тут і в базі)
  useEffect(() => {
    const cut = new Date();
    cut.setFullYear(cut.getFullYear() - 1);
    const cd = dayStr(cut);
    const keep = readEntries().filter((e) => e.day >= cd);
    try {
      localStorage.setItem(EKEY, JSON.stringify(keep));
    } catch {
      /* ignore */
    }
    if (user) {
      supabase.from('water_entries').delete().eq('user_id', user.id).lt('day', cd).then(() => {}, () => {});
      supabase.from('water_log').delete().eq('user_id', user.id).lt('day', cd).then(() => {}, () => {});
    }
  }, [user]);
  const savePlan = (p) => {
    setPlan(p);
    writePlan(p);
    supabase.auth.updateUser({ data: { water_plan: p } }).catch(() => {});
  };
  const pickStart = (ms) => savePlan({ start: ms, from: dayStr() });

  const setSize = (s) => {
    setGlass(s);
    lsSet('water-glass', s);
    supabase.auth.updateUser({ data: { water_glass: s } }).catch(() => {});
    setPicker(false);
  };

  // одна заповнена пляшка = одна випита порція; якщо їх потрібно понад 5, одна позначка = п'ята частина норми
  const need = Math.ceil(goal / glass);
  const slots = Math.min(5, Math.max(1, need));
  const unit = need <= 5 ? glass : goal / 5;
  const filled = Math.floor((ml + 1) / unit);
  return (
    <section className="card cw-card cw-water" aria-label={t('water.title')}>
      <div className="cw-head">
        <h2 className="cw-title">{t('water.title')}</h2>
        <button type="button" className="cw-round" aria-label={t('water.glassSize')} aria-expanded={picker} onClick={() => setPicker((v) => !v)}>
          <Icon name="settings" size={20} />
        </button>
      </div>
      <div className="cw-num">
        <b>{ml.toLocaleString(locale)}</b>
        <span>{t('water.of', { goal: goal.toLocaleString(locale) })}</span>
      </div>
      {picker && (
        <div className="cw-picker" role="group" aria-label={t('water.glassSize')}>
          <span className="cw-hint">{t('water.glassSize')}</span>
          <div className="cw-chips">
            {SIZES.map((s) => (
              <button type="button" key={s} className={'cw-chip' + (s === glass ? ' on' : '')} aria-pressed={s === glass} onClick={() => setSize(s)}>
                {s} {t('water.ml')}
              </button>
            ))}
          </div>
          <span className="cw-hint">{t('water.ramp.now')}</span>
          <div className="cw-chips">
            {START_CHOICES.filter((c) => c < target).map((c) => (
              <button type="button" key={c} className={'cw-chip' + (plan && !plan.off && plan.start === c ? ' on' : '')} aria-pressed={!!plan && !plan.off && plan.start === c} onClick={() => pickStart(c)}>
                {c} {t('water.ml')}
              </button>
            ))}
            <button type="button" className={'cw-chip' + (!plan || plan.off ? ' on' : '')} onClick={() => savePlan({ start: 0, from: dayStr(), off: true })}>
              {t('water.ramp.off')}
            </button>
          </div>
          <span className="cw-hint">{ramp.active ? t('water.ramp.info', { goal: goal.toLocaleString(locale), target: target.toLocaleString(locale), n: ramp.weeksLeft, step: ramp.step }) : t('water.ramp.hint')}</span>
        </div>
      )}
      <div className="cw-glasses">
        <button
          type="button"
          className="cw-gl add"
          aria-label={t('water.add', { n: glass })}
          onPointerDown={startHold}
          onPointerUp={endHold}
          onPointerLeave={endHold}
          onPointerCancel={endHold}
          onContextMenu={(e) => e.preventDefault()}
          onClick={() => { if (held.current) { held.current = false; return; } change(glass); }}
        >
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="8" y="5" width="8" height="3.600" rx="1.200" /><path d="M10.800 5V3.500h2.400V5" /><path className="bd" d="M8.6 8.6C7.4 9.8 7 10.6 7 11.7c0 1.2.8 2 1.200 2.800.3.6.3 1.200.3 2V19a1.500 1.500 0 0 0 1.500 1.500h4A1.500 1.500 0 0 0 15.500 19v-2.500c0-.8 0-1.400.3-2 .4-.8 1.200-1.600 1.200-2.800 0-1.100-.4-1.900-1.600-3.100" /><path d="M20 2.500v5M17.500 5h5" /></svg>
        </button>
        {Array.from({ length: slots }, (_, i) => i).map((i) => {
          const full = i < filled;
          return (
            <button type="button" key={i} className={'cw-gl' + (full ? ' full' : '')} aria-label={t('water.remove', { n: glass })} onClick={() => change(-glass)} disabled={!full}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="8" y="5" width="8" height="3.600" rx="1.200" /><path d="M10.800 5V3.500h2.400V5" /><path className="bd" d="M8.6 8.6C7.4 9.8 7 10.6 7 11.7c0 1.2.8 2 1.200 2.800.3.6.3 1.200.3 2V19a1.500 1.500 0 0 0 1.500 1.500h4A1.500 1.500 0 0 0 15.500 19v-2.500c0-.8 0-1.400.3-2 .4-.8 1.200-1.600 1.200-2.800 0-1.100-.4-1.900-1.600-3.100" /></svg>
            </button>
          );
        })}
      </div>
      <DrinkSheet
        open={drinks}
        glass={glass}
        entries={todayEntries}
        onClose={() => setDrinks(false)}
        onPick={(d) => { change(Math.round(glass * d.k), d.id, glass); setDrinks(false); }}
        onRemove={removeEntry}
      />
    </section>
  );
}
