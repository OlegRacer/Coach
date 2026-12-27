import { useEffect, useRef, useState } from 'react';
import { useEditing } from '../lib/widgets.js';
import WidgetSheet from './WidgetSheet.jsx';
import AddWorkout from '../components/AddWorkout.jsx';
import { runPlus } from '../lib/plusAction.js';
import { useAuth } from '../auth/index.jsx';
import { flushSync } from 'react-dom';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { useUi } from '../lib/ui.jsx';
import { useI18n } from '../i18n/index.jsx';

// Нижня панель вкладок у стилі iOS 26/27: плаваюча «скляна» капсула.
const TABS = [
  { to: '/', icon: 'barbell', key: 'nav.workouts', end: true, also: ['/section', '/exercise', '/program', '/anatomy', '/calories', '/equipment', '/training', '/workout', '/wk', '/soreness', '/body', '/diary', '/trainer', '/pack'] },
  { to: '/schedule', icon: 'calendar', key: 'nav.schedule' },
  { to: '/plans', icon: 'ticket', key: 'nav.plans' },
  { to: '/profile', icon: 'user', key: 'nav.profile' }
];

export default function TabBar() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { ui } = useUi();
  const glassBar = ui === 'next';
  const [adding, setAdding] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [editing] = useEditing();
  // на кореневих вкладках кнопка «назад» не потрібна (правило навігації iOS)
  const root = pathname === '/schedule' || pathname === '/plans';
  // сторінки вкладок (розклад, пакети, профіль, головна) без анімації появи: нічого не блимає
  const tabPage = ['/', '/schedule', '/plans', '/profile'].includes(pathname);
  useEffect(() => {
    const el = document.documentElement;
    if (tabPage) el.dataset.tabPage = '1';
    else delete el.dataset.tabPage;
    return () => delete el.dataset.tabPage;
  }, [tabPage]);
  useEffect(() => {
    const el = document.documentElement;
    if (root) el.dataset.tabRoot = '1';
    else delete el.dataset.tabRoot;
    return () => delete el.dataset.tabRoot;
  }, [root]);
  const isActive = (x) => (x.end ? pathname === '/' || (x.also || []).some((p) => pathname.startsWith(p)) : pathname.startsWith(x.to));
  const cur = TABS.findIndex(isActive);
  // Liquid Glass: сторінки міняються «каруселлю» (як екрани робочого столу) через View Transitions
  const goTo = (i) => {
    const vt = document.startViewTransition;
    if (!vt || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      navigate(TABS[i].to);
      return;
    }
    const el = document.documentElement;
    // перед каруселлю панель завжди повна: «стара» й «нова» картинки панелі мають однаковий розмір (інакше посеред переходу вона ламається)
    clearTimeout(hideTimer.current);
    small.current = false;
    el.dataset.bar = 'show';
    el.dataset.vt = i > cur ? 'fwd' : 'back';
    const tr = document.startViewTransition(() => {
      flushSync(() => navigate(TABS[i].to));
    });
    const done = () => delete el.dataset.vt;
    tr.finished.then(done, done);
  };
  const go = (e, i) => {
    if (suppress.current) {
      e.preventDefault();
      suppress.current = false;
      return;
    }
    if (!glassBar || i === cur || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    goTo(i);
  };
  // Перетягування бульбашки: беремо її пальцем (на активній вкладці), тягнемо, відпускаємо на потрібній вкладці
  const nav = useRef(null);
  const suppress = useRef(false);
  const dr = useRef(null);
  const step = () => {
    const w = nav.current.getBoundingClientRect().width;
    return (w - 24) / 4 + 4;
  };
  const onDown = (e) => {
    if (!glassBar || cur < 0 || e.button > 0) return;
    const tab = e.target.closest && e.target.closest('.tab');
    if (!tab || !tab.classList.contains('active')) return;
    dr.current = { x: e.clientX, id: e.pointerId, moved: false };
  };
  const onMove = (e) => {
    const d = dr.current;
    if (!d) return;
    if (!d.moved) {
      if (Math.abs(e.clientX - d.x) < 6) return;
      d.moved = true;
      nav.current.setPointerCapture(d.id);
      nav.current.dataset.drag = '1';
    }
    const st = step();
    const pos = Math.min(3 * st, Math.max(0, cur * st + e.clientX - d.x));
    nav.current.style.setProperty('--drag', pos + 'px');
    d.idx = Math.round(pos / st);
  };
  const onUp = () => {
    const d = dr.current;
    dr.current = null;
    if (!d || !d.moved) return;
    suppress.current = true;
    setTimeout(() => (suppress.current = false), 50);
    const el = nav.current;
    delete el.dataset.drag;
    el.style.removeProperty('--drag');
    if (d.idx !== undefined && d.idx !== cur) goTo(d.idx);
  };
  // Панель як в Instagram: прокрутка вниз → панель стискається (+ ховається всередину), вгору → одразу розгортається.
  // Прокрутка вгору розгортає її одразу; так само дотик до нижнього краю та перехід на іншу сторінку. Після 5 с простою вона знову стискається.
  // Горизонтальні свайпи її не викликають.
  const hideTimer = useRef(null);
  const small = useRef(false); // стан панелі переживає перехід між вкладками
  useEffect(() => {
    const root = document.documentElement;
    // на комп'ютері (миша) панель теж стискається; розгортається, коли курсор біля нижнього краю
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const apply = (show) => { small.current = !show; root.dataset.bar = show ? 'show' : 'hide'; };
    // після переходу на іншу вкладку скрол скидається вгору — це не жест користувача, тож 600 мс ігноруємо
    const quiet = Date.now() + 600;
    // після 5 секунд без дій панель сама стискається
    const settle = (ms = 5000) => {
      clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => apply(false), ms);
    };
    let last = Math.max(0, window.scrollY);
    const onScroll = () => {
      // «пружина» iOS на краях сторінки (scrollY за межами 0…max) ігнорується: рахуємо лише справжній скрол
      if (Date.now() < quiet) { last = Math.max(0, window.scrollY); return; }
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const y = Math.min(max, Math.max(0, window.scrollY));
      if (Math.abs(y - last) < 3) return;
      const down = y > last;
      last = y;
      if (down && y > 12) { apply(false); clearTimeout(hideTimer.current); return; }
      // скрол вгору (чи вже нагорі) — панель одразу повна
      apply(true);
      settle();
    };
    // дотик біля нижнього краю розгортає панель
    const onTouch = (e) => {
      // тап по самій панелі чи «+» (перемикання вкладки) розмір не змінює
      if (e.target && e.target.closest && e.target.closest('.tabbar')) {
        // маленька панель: дотик до активної вкладки розгортає її (щоб тягнути бульбашку);
        // дотик до іншої вкладки одразу відкриває її, а панель стає повною вже на новій сторінці
        if (root.dataset.bar === 'hide') {
          if (e.target.closest('.tab.active')) {
            apply(true);
            settle();
            suppress.current = true;
            setTimeout(() => (suppress.current = false), 450);
          } else if (e.target.closest('.tab')) {
            small.current = false;
          }
        }
        return;
      }
      if (e.target && e.target.closest && e.target.closest('.tab-add')) return;
      const y = e.touches && e.touches[0] ? e.touches[0].clientY : 0;
      if (y > window.innerHeight - 90) { apply(true); settle(); }
    };
    // перша поява — повна панель; після переходу між вкладками лишається той самий розмір (маленька лишається маленькою)
    if (small.current) { root.dataset.bar = 'hide'; } else { apply(true); settle(); }
    const onMouse = (e) => {
      if (Date.now() < quiet) return;
      const near = e.clientY > window.innerHeight - 110 || (e.target && e.target.closest && e.target.closest('.tabbar, .tab-add'));
      if (near) { if (root.dataset.bar !== 'show') apply(true); settle(); }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    if (coarse) window.addEventListener('touchstart', onTouch, { passive: true });
    else window.addEventListener('mousemove', onMouse, { passive: true });
    return () => {
      window.removeEventListener('mousemove', onMouse);
      clearTimeout(hideTimer.current);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('touchstart', onTouch);
      delete root.dataset.bar;
    };
  }, [pathname]);
  // у редакторах адмінки панель не потрібна: більше місця для форм (return після всіх хуків)
  if (pathname.startsWith('/admin') || editing) return null;
  const showAdd = !!user && (pathname === '/' || pathname === '/schedule');
  return (
    <>
    <nav ref={nav} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} className={'tabbar' + (glassBar ? ' glass' : '')} aria-label={t('nav.tabs')} style={{ '--i': Math.max(cur, 0) }} data-none={cur < 0 ? '1' : undefined}>
      {glassBar && <span className="tab-bubble" aria-hidden="true" />}
      {TABS.map((x, i) => {
        const active = i === cur;
        return (
          <NavLink key={x.to} to={x.to} data-tour={'tab-' + x.to} draggable={false} onClick={(e) => go(e, i)} className={'tab' + (active ? ' active' : '')} aria-current={active ? 'page' : undefined}>
            <span className="tab-ic">
              <Icon name={x.icon} size={26} />
            </span>
            <span className="tab-label">{t(x.key)}</span>
          </NavLink>
        );
      })}
    </nav>
    {showAdd && (
      <button type="button" className="tab-add glass" aria-label={t('aw.add')} aria-haspopup="dialog" onClick={() => { if (!runPlus()) setSheet(true); }}>
        <Icon name="plus" size={24} />
      </button>
    )}
    <WidgetSheet open={sheet} onClose={() => setSheet(false)} onAddWorkout={() => setAdding(true)} canEdit={pathname === '/'} />
    {adding && <AddWorkout onClose={() => setAdding(false)} onSaved={() => window.dispatchEvent(new Event('schedule:changed'))} />}
    </>
  );
}
