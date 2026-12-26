import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n/index.jsx';
import useScrollLock from '../lib/useScrollLock.js';
import useFastTap from '../lib/useFastTap.js';
import useSheetDrag from '../lib/useSheetDrag.js';
import { analyzeFood, shrinkPhoto } from '../lib/ai.js';
import FeatureLock from './FeatureLock.jsx';
import FoodCamera from './FoodCamera.jsx';
import PlatesBox from './PlatesBox.jsx';
import { getPlates, usePlates, noteAdjust, adjustHint } from '../lib/plates.js';
import { useFeature } from '../lib/features.js';
import { DRINKS } from '../lib/waterPlan.js';
import { useDishes, saveDish, removeDish, touchDish, findDish } from '../lib/dishes.js';
import { NV_IDS, NV_KEY } from '../lib/quality.js';
import { addWater, addFood, removeFood, getDay, foodTotals, useDiaryTick } from '../lib/diary.js';

const BLANK = { name: '', kcal: '', p: '', f: '', c: '', fib: '', nv: 0 };
const n0 = (v) => {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

// Додати їжу вручну (ккал і БЖВ) + підсумок за день проти норми. Далі сюди підключимо ШІ.
export default function FoodSheet({ open, day, goals, onClose }) {
  const { t, locale } = useI18n();
  const [ai, setAi] = useState({ text: '', img: '', imgUrl: '', busy: false, msg: '' });
  const fileRef = useRef(null);
  const plates = usePlates();
  const [cam, setCam] = useState(false);
  const [plateId, setPlateId] = useState('');
  const [shot, setShot] = useState(null); // { plate, card } — фото зроблено камерою з посудом
  const [base, setBase] = useState(null); // оцінка ШІ до поправки: { kcal,p,f,c,fib,grams,cardFound,card }
  const [pct, setPct] = useState(100);
  const [fromDish, setFromDish] = useState(false); // обрана збережена страва: блок опису/фото ховаємо
  const [real, setReal] = useState('');
  const [added, setAdded] = useState(null); // підтвердження «Додано» угорі шторки
  const aiOk = useFeature('ai_food');
  useDiaryTick();
  useScrollLock(open);
  const [sheetRef, drag] = useSheetDrag(open, onClose);
  const [f, setF] = useState(BLANK);
  const [dk, setDk] = useState(null);
  const dishes = useDishes();
  const [dq, setDq] = useState('');
  const [ban, setBan] = useState(() => { try { return localStorage.getItem('ai:ban') || ''; } catch { return ''; } });
  const banned = !!ban && new Date(ban).getTime() > Date.now();
  useEffect(() => {
    if (open) {
      setF(BLANK);
      setAi({ text: '', img: '', imgUrl: '', busy: false, msg: '' });
      setDk(null);
      setShot(null);
      setBase(null);
      setPct(100);
      setReal('');
      setFromDish(false);
    }
  }, [open]);
  const pickPhoto = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const img = await shrinkPhoto(file);
      setShot(null);
      setAi((a) => ({ ...a, img, imgUrl: 'data:image/jpeg;base64,' + img, msg: '' }));
    } catch {
      setAi((a) => ({ ...a, msg: t('ai.err.failed') }));
    }
  };
  const effCard = () => plates.card || !curPlate(); // без посуду міряємо лише по картці
  const curPlate = () => { const pl = getPlates(); return pl.list.find((x) => x.id === (plateId || pl.def)) || pl.list[0] || null; };
  const openCam = async () => {
        // iPhone просить дозвіл на датчик нахилу саме після дотику
    try { if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') await DeviceOrientationEvent.requestPermission(); } catch { /* ignore */ }
    setCam(true);
  };
  const onShot = ({ b64, url }) => {
    setCam(false);
    setShot({ plate: curPlate(), card: effCard() });
    setAi((a) => ({ ...a, img: b64, imgUrl: url, msg: '' }));
  };
  const scaled = (v, k) => (v === '' || v == null ? '' : String(Math.round(parseFloat(v) * k * 10) / 10));
  const applyPct = (k) => {
    if (!base) return;
    setPct(k);
    setF((x) => ({ ...x, kcal: String(Math.round(base.kcal * k / 100)), p: scaled(base.p, k / 100), f: scaled(base.f, k / 100), c: scaled(base.c, k / 100), fib: base.fib === '' ? '' : scaled(base.fib, k / 100) }));
    setDk((d) => (d && base.ml ? { ...d, ml: String(Math.round(base.ml * k / 100)) } : d));
  };
  const onReal = (v) => {
    setReal(v);
    const g = n0(v);
    if (base && base.grams > 0 && g > 0) applyPct(Math.round(Math.max(20, Math.min(300, (g / base.grams) * 100))));
  };
  const recognize = async () => {
    if (banned || ai.busy || (!ai.text.trim() && !ai.img)) return;
    setAi((a) => ({ ...a, busy: true, msg: t('ai.working') }));
    const r = await analyzeFood({
      text: ai.text.trim(),
      image: ai.img,
      lang: locale,
      ctx: shot ? { plate_cm: shot.plate ? shot.plate.cm : undefined, plate_name: shot.plate ? shot.plate.name : undefined, card: !!shot.card, adj: shot.plate ? adjustHint(shot.plate) : 0 } : undefined,
      onWait: (sec) => setAi((a) => ({ ...a, msg: t('ai.queue', { n: sec }) }))
    });
    if (r && r.ok) {
      setF({ name: r.name || ai.text.trim().slice(0, 60), kcal: String(r.kcal), p: String(r.protein), f: String(r.fat), c: String(r.carbs), fib: r.fiber != null ? String(r.fiber) : '', nv: r.nova >= 1 && r.nova <= 3 ? r.nova : 0 });
      setDk(r.drink && DRINKS.some((d) => d.id === r.drink) ? { id: r.drink, ml: String(r.ml || 250), on: true } : null);
      setBase({ kcal: r.kcal, p: r.protein, f: r.fat, c: r.carbs, fib: r.fiber != null ? r.fiber : '', grams: r.grams || 0, ml: r.drink ? r.ml || 250 : 0, cardMiss: !!(shot && shot.card && r.card_found === false) });
      setPct(100);
      setReal('');
      setAi((a) => ({ ...a, busy: false, msg: t('ai.done') }));
    } else {
      if (r && (r.error === 'banned' || (r.error === 'no_food' && r.until))) {
        const time = new Date(r.until).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        try { localStorage.setItem('ai:ban', r.until); } catch { /* */ }
        setBan(r.until);
        setAi((a) => ({ ...a, busy: false, msg: t(r.error === 'banned' ? 'ai.err.banned' : 'ai.err.no_food_ban', { time }) }));
        return;
      }
      if (r && r.error === 'no_food' && r.strike >= 1) {
        setAi((a) => ({ ...a, busy: false, msg: t('ai.err.no_food_warn', { n: Math.max(1, 3 - r.strike) }) }));
        return;
      }
      const key = ['hour_limit', 'no_food', 'not_configured', 'busy', 'too_big', 'auth', 'no_access'].includes(r && r.error) ? r.error : 'failed';
      setAi((a) => ({ ...a, busy: false, msg: t('ai.err.' + key, { n: r && r.limit, min: Math.max(1, Math.ceil(((r && r.retry_after) || 60) / 60)) }) }));
    }
  };
  useEffect(() => {
    if (!open) return undefined;
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const auto = Math.round(4 * n0(f.p) + 9 * n0(f.f) + 4 * n0(f.c));
  const kcal = n0(f.kcal) || auto;
  const dmeta = dk && DRINKS.find((d) => d.id === dk.id);
  const dml = dk && dk.on ? Math.round(n0(dk.ml)) : 0;
  useEffect(() => {
    if (!added) return undefined;
    const id = setTimeout(() => setAdded(null), 3500);
    return () => clearTimeout(id);
  }, [added]);
  const lastScroll = useRef(0);
  useEffect(() => {
    const el = sheetRef.current;
    if (!open || !el) return undefined;
    const f = () => { lastScroll.current = Date.now(); };
    el.addEventListener('scroll', f, { passive: true });
    return () => el.removeEventListener('scroll', f);
  }, [open, sheetRef]);
  const toTop = () => {
    const el = sheetRef.current;
    if (el && el.scrollTo) el.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const add = () => {
    if (!kcal && !dml) return;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (shot && shot.plate && base && pct !== 100) noteAdjust(shot.plate.id, pct / 100);
    if (f.name.trim()) touchDish(f.name);
    if (kcal) addFood({ day, name: f.name.trim(), kcal, p: n0(f.p), f: n0(f.f), c: n0(f.c), fib: String(f.fib).trim() === '' ? null : n0(f.fib), nv: f.nv });
    if (dml && dmeta) addWater({ day, drink: dmeta.id, raw_ml: dml, ml: Math.round(dml * dmeta.k) });
    setAdded({ name: f.name.trim() || t('food.meal'), kcal: kcal || 0 });
    setF(BLANK);
    setDk(null);
    setBase(null);
    setPct(100);
    setReal('');
    setFromDish(false);
    toTop();
  };
  const addTap = useFastTap(add, lastScroll);
  const pick = (d) => {
    setFromDish(true);
    setF({ name: d.name, kcal: String(d.kcal || ''), p: String(d.p || ''), f: String(d.f || ''), c: String(d.c || ''), fib: d.fib != null ? String(d.fib) : '', nv: d.nv || 0 });
    setDk(d.drink && DRINKS.some((x) => x.id === d.drink) ? { id: d.drink, ml: String(d.ml || 250), on: true } : null);
  };
  // Тап по вже з'їденому: назва й БЖВ підставляються в поля, лишається натиснути «Додати» (ще одна порція без сканування)
  const again = (e) => {
    setFromDish(true);
    setF({ name: e.name || '', kcal: String(e.kcal || ''), p: String(e.p || ''), f: String(e.f || ''), c: String(e.c || ''), fib: e.fib != null ? String(e.fib) : '', nv: e.nv || 0 });
    setDk(null);
    setBase(null);
    setPct(100);
    toTop();
  };
  const saved = f.name.trim() ? findDish(f.name) : null;
  const doSave = () => saveDish({ name: f.name, kcal, p: n0(f.p), f: n0(f.f), c: n0(f.c), ...(String(f.fib).trim() !== '' ? { fib: n0(f.fib) } : {}), ...(f.nv ? { nv: f.nv } : {}), ...(dmeta ? { drink: dmeta.id, ml: Math.round(n0(dk.ml)) } : {}) });
  const shown = dishes.filter((d) => !dq.trim() || d.name.toLowerCase().includes(dq.trim().toLowerCase()));
  const tot = foodTotals(day);
  const list = getDay(day).f.slice().reverse();
  const row = (id, label, v, g, unit) => (
    <div className="fd-bal" key={id}>
      <span>{label}</span>
      <b>{Math.round(v).toLocaleString(locale)}{g ? ` / ${Math.round(g).toLocaleString(locale)}` : ''} {unit}</b>
      {g > 0 && <i style={{ width: Math.min(100, (v / g) * 100) + '%' }} className={v > g * 1.1 ? 'over' : ''} />}
    </div>
  );
  return createPortal(
    <div className={'sheet-root' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={t('food.add')} style={drag ? { transform: `translateY(${drag}px)`, transition: 'none' } : undefined}>
        <div className="sheet-head"><span className="sheet-grab" aria-hidden="true" /></div>
        <div className="sheet-body macro-food">
          <h2 className="h2">{t('food.add')}</h2>
          {added && <p className="fd-added" role="status">✓ {t('food.addedMsg', { name: added.name, kcal: added.kcal })}</p>}
          <div className="fd-bals">
            {row('k', t('food.kcal'), tot.kcal, goals.kcal, t('cw.unit'))}
            {row('p', t('cal.macro.protein'), tot.p, goals.protein, t('cal.gram'))}
            {row('f', t('cal.macro.fat'), tot.f, goals.fat, t('cal.gram'))}
            {row('c', t('cal.macro.carbs'), tot.c, goals.carbs, t('cal.gram'))}
          </div>
          <details className="ex-pick dish-pick">
            <summary>{t('dish.title')}{dishes.length ? ` · ${dishes.length}` : ''}</summary>
            {dishes.length === 0 && <p className="muted small">{t('dish.empty')}</p>}
            {dishes.length > 8 && <input className="fd-name" type="search" placeholder={t('dish.search')} value={dq} onChange={(e) => setDq(e.target.value)} />}
            <div className="macro-food-list dish-list">
              {shown.map((d) => (
                <div className="macro-food-row" key={d.id}>
                  <button type="button" className="dish-main" onClick={() => pick(d)}>
                    <span className="macro-food-name">{d.name}<small className="muted">{d.p} / {d.f} / {d.c} {t('cal.gram')}{d.drink ? ` · ${d.ml} ${t('water.ml')}` : ''}</small></span>
                    <b>{d.kcal} {t('cw.unit')}</b>
                  </button>
                  <button type="button" className="macro-x drink-del" aria-label={t('dish.remove')} onClick={() => removeDish(d.id)}>✕</button>
                </div>
              ))}
            </div>
          </details>
          {fromDish && f.name.trim() ? null : !aiOk ? <FeatureLock id="ai_food" /> : (
          <div className="ai-box">
              <textarea className="fd-name ai-text" rows={2} maxLength={500} placeholder={t('ai.placeholder')} value={ai.text} onChange={(e) => setAi((a) => ({ ...a, text: e.target.value }))} />
              <div className="ai-row">
                <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickPhoto} />
                <button type="button" className="btn-ghost btn-small" onClick={() => fileRef.current && fileRef.current.click()}>{ai.img ? t('ai.photoChange') : t('ai.photo')}</button>
                <button type="button" className="btn-ghost btn-small" onClick={openCam}>{t('fc.camera')}</button>
                {ai.imgUrl && <img className="ai-thumb" src={ai.imgUrl} alt="" />}
                <button type="button" className="btn-primary btn-small ai-go" disabled={banned || ai.busy || (!ai.text.trim() && !ai.img)} onClick={recognize}>{ai.busy ? '…' : t('ai.go')}</button>
              </div>
              <PlatesBox sel={plateId} onSel={setPlateId} />
              {banned && !ai.msg && <p className="muted small ai-msg" role="status">{t('ai.err.banned', { time: new Date(ban).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })}</p>}
              {ai.msg && <p className="muted small ai-msg" role="status">{ai.msg}</p>}
            </div>
          )}
          {base && (
            <div className="fc-adj">
              <div className="row between"><b>{t('fc.portion')}</b><span>{pct}%{base.grams > 0 ? ` · ${Math.round(base.grams * pct / 100)} ${t('fc.g')}` : ''}</span></div>
              <input type="range" min="50" max="150" step="5" value={Math.min(150, Math.max(50, pct))} onChange={(e) => applyPct(+e.target.value)} aria-label={t('fc.portion')} />
              <div className="row between muted small"><span>{t('fc.less')}</span><span>{t('fc.more')}</span></div>
              {base.cardMiss && <p className="muted small">{t('fc.noCard')}</p>}
              <label className="fc-real"><span>{t('fc.real')}</span><input type="number" inputMode="decimal" min="0" placeholder={t('fc.g')} value={real} onChange={(e) => onReal(e.target.value)} /></label>
            </div>
          )}
          <input className="fd-name" type="text" placeholder={t('food.name')} value={f.name} onChange={set('name')} maxLength={60} />
          <div className="fd-grid">
            <label><span>{t('food.kcal')}</span><input type="number" inputMode="decimal" min="0" placeholder={auto ? String(auto) : '0'} value={f.kcal} onChange={set('kcal')} /></label>
            <label><span>{t('cal.macro.protein')}</span><input type="number" inputMode="decimal" min="0" placeholder="0" value={f.p} onChange={set('p')} /></label>
            <label><span>{t('cal.macro.fat')}</span><input type="number" inputMode="decimal" min="0" placeholder="0" value={f.f} onChange={set('f')} /></label>
            <label><span>{t('cal.macro.carbs')}</span><input type="number" inputMode="decimal" min="0" placeholder="0" value={f.c} onChange={set('c')} /></label>
          </div>
          <div className="fq-form">
            <label><span>{t('fq.fiber')}</span><input type="number" inputMode="decimal" min="0" placeholder="0" value={f.fib} onChange={set('fib')} /></label>
            <div className="fq-nv" role="group" aria-label={t('fq.proc')}>
              {NV_IDS.map((id) => (
                <button type="button" key={id} className={'fq-chip nv' + id + (f.nv === id ? ' on' : '')} aria-pressed={f.nv === id} onClick={() => setF((x) => ({ ...x, nv: x.nv === id ? 0 : id }))}>{t('fq.' + NV_KEY[id])}</button>
              ))}
            </div>
            <small className="muted">{t('fq.procHint')}</small>
          </div>
          {dk && dmeta && (
            <div className="ai-drink">
              <label className="ai-drink-on">
                <input type="checkbox" checked={dk.on} onChange={(e) => setDk((x) => ({ ...x, on: e.target.checked }))} />
                <span>{t('ai.drinkAdd', { name: t('drink.' + dk.id) })}</span>
              </label>
              <label className="ai-drink-ml">
                <input type="number" inputMode="numeric" min="0" max="2000" value={dk.ml} onChange={(e) => setDk((x) => ({ ...x, ml: e.target.value }))} disabled={!dk.on} />
                <span>{t('water.ml')}</span>
              </label>
              {dk.on && dml > 0 && <small className="muted">{dmeta.k < 0 ? '−' : '+'}{Math.abs(Math.round(dml * dmeta.k))} {t('water.ml')}</small>}
            </div>
          )}
          {f.name.trim() && kcal > 0 && (
            <button type="button" className="btn-ghost btn-small dish-save" onClick={doSave}>
              {saved && saved.kcal === kcal ? '✓ ' + t('dish.saved') : '☆ ' + (saved ? t('dish.update') : t('dish.save'))}
            </button>
          )}
          <button type="button" className="btn-primary fd-add" disabled={!kcal && !dml} onMouseDown={(e) => e.preventDefault()} {...addTap}>{t('food.addBtn')}</button>
          {list.length > 0 && (
            <>
              <h3 className="h3 drink-today">{t('food.today')}</h3>
              <span className="muted small">{t('food.again')}</span>
              <div className="macro-food-list">
                {list.map((e) => (
                  <div className="macro-food-row" key={e.id}>
                    <span className="macro-food-name" role="button" tabIndex={0} style={{ cursor: 'pointer' }} title={t('food.again')} onClick={() => again(e)} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') again(e); }}>
                      {e.name || t('food.meal')}{e.nv ? <span className={'fq-tag nv' + e.nv}>{t('fq.' + NV_KEY[e.nv])}</span> : null}
                      <small className="muted">{e.p} / {e.f} / {e.c} {t('cal.gram')} · {new Date(e.ts).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</small>
                    </span>
                    <span className="macro-food-g drink-row-r">
                      <b>{e.kcal} {t('cw.unit')}</b>
                      <button type="button" className="macro-x drink-del" aria-label={t('drink.remove')} onClick={() => removeFood(day, e.id)}>✕</button>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      <FoodCamera open={cam} plate={curPlate()} card={effCard()} onShot={onShot} onClose={() => setCam(false)} />
    </div>,
    document.body
  );
}
