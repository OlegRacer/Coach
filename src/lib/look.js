// Налаштування вигляду: градієнти (сторінка, плитки, рядки списків) і акценти.
// Нічого не змінює, поки налаштування збігаються зі стандартними: тоді <style> порожній і діє grad.css.
// Інакше з налаштувань збирається CSS-перевизначення (однакове для превʼю й застосування).
// Пізніше сюди ж можна підвантажувати спільні налаштування з сервера (див. setBase).

const KEY = 'look:v1';
const STYLE_ID = 'app-look';

export const ANCHORS = {
  TL: [0, 0], T: [50, 0], TR: [100, 0],
  L: [0, 50], C: [50, 50], R: [100, 50],
  BL: [0, 100], B: [50, 100], BR: [100, 100],
};
export const ANCHOR_ORDER = ['TL', 'T', 'TR', 'L', 'C', 'R', 'BL', 'B', 'BR'];
// Сяйво сторінки лежить угорі, тому нижній ряд для нього не має сенсу
export const PAGE_ANCHORS = ['TL', 'T', 'TR', 'L', 'C', 'R'];
// Усі групи градієнтів: сторінка, плитки розділів, рядки, картки (Калорії, Вода, решта), сторінка вправи, сторінки тренувань
export const GROUPS = ['page', 'tile', 'list', 'cal', 'water', 'card', 'ex', 'train'];
// Групи, що малюються як сяйво сторінки (висота в px, привʼязка до верху)
const GLOW = ['page', 'train', 'ex'];

const g = (o) => ({ src: 'acc', hue: 88, sat: 50, lig: 68, int: 30, two: false, hue2: 210, shape: 'radial', ang: 100, pos: 'T', reach: 70, h: 420, mode: 'sect', ...o });

// Стандартний вигляд = те, що зараз у grad.css
export const DEFAULTS = {
  dark: {
    acc: { hue: 88, sat: 50, lig: 71 },
    page: g({ int: 30, two: true, hue2: 210, pos: 'T', reach: 110, h: 420 }),
    tile: g({ mode: 'sect', int: 30, pos: 'TL', reach: 70 }),
    list: g({ int: 16, shape: 'linear', ang: 100, reach: 60 }),
    cal: g({ shape: 'linear', ang: 0, int: 22, reach: 60, pos: 'B' }),
    water: g({ src: 'custom', hue: 213, sat: 100, lig: 74, shape: 'linear', ang: 0, int: 22, reach: 60, pos: 'B' }),
    card: g({ shape: 'linear', ang: 0, int: 22, reach: 55, pos: 'B' }),
    ex: g({ shape: 'linear', ang: 0, int: 38, reach: 100, h: 440, pos: 'B' }),
    train: g({ int: 30, two: true, hue2: 210, pos: 'T', reach: 110, h: 420 }),
  },
  light: {
    acc: { hue: 93, sat: 40, lig: 55 },
    page: g({ int: 0, two: true, hue2: 215, pos: 'T', reach: 120, h: 440 }),
    tile: g({ src: 'custom', hue: 0, sat: 0, lig: 0, mode: 'one', int: 10, pos: 'BR', reach: 71 }),
    list: g({ src: 'custom', hue: 0, sat: 0, lig: 0, int: 10, pos: 'BR', reach: 71 }),
    cal: g({ src: 'custom', hue: 0, sat: 0, lig: 0, shape: 'linear', ang: 0, int: 7, reach: 55, pos: 'B' }),
    water: g({ src: 'custom', hue: 0, sat: 0, lig: 0, shape: 'linear', ang: 0, int: 7, reach: 55, pos: 'B' }),
    card: g({ src: 'custom', hue: 0, sat: 0, lig: 0, shape: 'linear', ang: 0, int: 7, reach: 55, pos: 'B' }),
    ex: g({ src: 'custom', hue: 0, sat: 0, lig: 0, shape: 'linear', ang: 0, int: 10, reach: 100, h: 440, pos: 'B' }),
    train: g({ int: 0, two: true, hue2: 215, pos: 'T', reach: 120, h: 440 }),
  },
};

const clone = (x) => JSON.parse(JSON.stringify(x));
const num = (v, lo, hi, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

// Доводить будь-який обʼєкт до коректного вигляду (кожне поле в межах, відсутнє береться зі стандартного)
export function normalize(raw, base = DEFAULTS) {
  const out = clone(base);
  ['dark', 'light'].forEach((t) => {
    const r = (raw && raw[t]) || {};
    const a = out[t].acc;
    if (r.acc) {
      a.hue = num(r.acc.hue, 0, 360, a.hue);
      a.sat = num(r.acc.sat, 0, 100, a.sat);
      a.lig = num(r.acc.lig, 30, 85, a.lig);
    }
    GROUPS.forEach((k) => {
      const c = out[t][k];
      const s = r[k];
      if (!s) return;
      if (s.src === 'acc' || s.src === 'custom') c.src = s.src;
      if (s.mode === 'sect' || s.mode === 'one') c.mode = s.mode;
      if (s.shape === 'radial' || s.shape === 'linear') c.shape = s.shape;
      if (ANCHORS[s.pos]) c.pos = s.pos;
      c.hue = num(s.hue, 0, 360, c.hue);
      c.sat = num(s.sat, 0, 100, c.sat);
      c.lig = num(s.lig, 0, 90, c.lig);
      c.int = num(s.int, 0, 70, c.int);
      c.hue2 = num(s.hue2, 0, 360, c.hue2);
      c.ang = num(s.ang, 0, 360, c.ang);
      c.reach = num(s.reach, 20, 160, c.reach);
      c.h = num(s.h, 200, 800, c.h);
      if (typeof s.two === 'boolean') c.two = s.two;
    });
  });
  return out;
}

let remote = null; // спільний вигляд із сервера (пізніше); поки не використовується
export const setBase = (o) => { remote = o ? normalize(o) : null; };

export function readLook() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw) return normalize(raw);
  } catch { /* зіпсоване сховище = стандартний вигляд */ }
  return remote ? clone(remote) : clone(DEFAULTS);
}
export function saveLook(o) {
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* ignore */ }
}
export function clearLook() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
export const hasSaved = () => {
  try { return !!localStorage.getItem(KEY); } catch { return false; }
};

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const isDefault = (o) => same(normalize(o), DEFAULTS);

// ---------- кольори ----------
const r1 = (n) => Math.round(n * 10) / 10;
const hsl = (h, s, l, a = 1) => `hsl(${r1(((h % 360) + 360) % 360)} ${r1(Math.min(100, Math.max(0, s)))}% ${r1(Math.min(100, Math.max(0, l)))}% / ${a})`;

// Колір градієнта з прозорістю alpha (0..1); sect = колір розділу плитки (--sc)
function color(c, alpha, sect) {
  const p = Math.round(alpha * 100);
  if (c.src === 'acc') return `color-mix(in srgb, ${sect ? 'var(--sc, var(--g-a))' : 'var(--g-a)'} ${p}%, transparent)`;
  if (sect) return `color-mix(in srgb, var(--sc, ${hsl(c.hue, c.sat, c.lig, 1)}) ${p}%, transparent)`;
  return hsl(c.hue, c.sat, c.lig, +alpha.toFixed(3));
}

export function gradient(c, kind) {
  const a = c.int / 100;
  const sect = kind === 'tile' && c.mode === 'sect';
  const c1 = color(c, a, sect);
  const c2 = c.two ? hsl(c.hue2, 70, 72, +(a * 0.4).toFixed(3)) : '';
  if (c.shape === 'linear') {
    const mid = c2 ? `, ${c2} ${Math.round(c.reach / 2)}%` : '';
    return `linear-gradient(${Math.round(c.ang)}deg, ${c1} 0%${mid}, transparent ${Math.round(c.reach)}%)`;
  }
  const [x, y] = ANCHORS[c.pos] || ANCHORS.T;
  const fy = y / 100;
  const ry = fy === 0 || fy === 1 ? c.h * 0.81 : Math.min(c.h * 0.81, Math.min(fy, 1 - fy) * c.h);
  const size = GLOW.includes(kind) ? `${Math.round(c.reach)}% ${Math.round(ry)}px` : `${Math.round(c.reach)}% ${Math.round(c.reach * 1.2)}%`;
  const mid = c2 ? `, ${c2} 55%` : '';
  return `radial-gradient(ellipse ${size} at ${x}% ${y}%, ${c1} 0%${mid}, transparent 100%)`;
}

// hsl (градуси, %, %) -> "r,g,b" для змінних на кшталт --cw
function rgbOf(h, sat, lig) {
  const S = Math.min(100, Math.max(0, sat)) / 100, L = Math.min(100, Math.max(0, lig)) / 100;
  const k = (n) => (n + (((h % 360) + 360) % 360) / 30) % 12;
  const f = (n) => L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255)).join(',');
}

// ---------- акценти ----------
function accentCss(t, A) {
  const dk = t === 'dark';
  const { hue: h, sat: s, lig: l } = A;
  const main = hsl(h, s, l);
  const on = l >= 52 ? hsl(h, 100, 8) : '#ffffff';
  const sel = `html[data-skin="grad"][data-theme="${t}"]`;
  const ppFrom = dk ? hsl(h - 6, s * 0.32, 53) : hsl(h - 3, s * 1.1, 78);
  const ppTo = dk ? hsl(h + 6, s * 0.44, 38) : hsl(h + 7, s * 0.8, 70);
  const ppFg = dk ? hsl(h, 55, 92) : '#ffffff';
  // у світлій темі --g-a (яскравий акцент для кілець, градієнтів) і текстовий акцент (--m-primary) — різні відтінки
  const text = dk ? main : hsl(h, s * 1.9, 27);
  const out = [];
  out.push(`${sel}{--m-primary:${text} !important;--accent:${text} !important;--m-on-primary:${dk ? on : '#ffffff'} !important;--on-accent:${dk ? on : '#ffffff'} !important;--g-a:${main} !important;--pp-bg:linear-gradient(135deg, ${ppFrom} 0%, ${ppTo} 100%) !important;--pp-fg:${ppFg} !important;}`);
  if (dk) {
    const top = hsl(h, s * 1.1, 76), mid = hsl(h, s * 0.9, 64), bot = hsl(h, s * 0.6, 29), dfg = hsl(h, 60, 8);
    const grad = `linear-gradient(180deg, ${top} 0%, ${mid} 45%, ${bot} 100%)`;
    out.push(`html[data-skin="grad"][data-ui][data-theme="dark"] .day.today{background:${grad} !important;color:${dfg} !important;}`);
    out.push(`html[data-skin="grad"][data-ui][data-theme="dark"] .day.today .day-name{color:${dfg} !important;}`);
    out.push(`html[data-skin="grad"][data-theme="dark"] .cw-lv.on{background:${grad} !important;color:${dfg} !important;}`);
    out.push(`html[data-skin="grad"][data-theme="dark"] .sheet{background:linear-gradient(180deg, var(--card) 0%, var(--card) 52%, color-mix(in srgb, var(--g-a) 26%, var(--card)) 100%) !important;}`);
  } else {
    const strong = hsl(h, s * 1.2, 43), pale = hsl(h, s, 90);
    out.push(`html[data-skin="grad"][data-ui][data-theme="light"] .day.today{background:${strong} !important;}`);
    out.push(`html[data-skin="grad"][data-theme="light"] .day{background:${pale} !important;}`);
    out.push(`html[data-skin="grad"][data-theme="light"] .day.sel:not(.today){box-shadow:inset 0 0 0 2px ${strong} !important;}`);
    out.push(`html[data-skin="grad"][data-theme="light"] .day.today.sel{box-shadow:0 0 0 2px #fff, 0 0 0 4px ${strong} !important;}`);
    out.push(`html[data-theme="light"] .cw-lv{background:${pale} !important;}`);
    out.push(`html[data-theme="light"] .cw-lv.on{background:${strong} !important;}`);
    out.push(`html[data-skin="grad"][data-theme="light"] .sheet{background:linear-gradient(180deg, var(--card) 0%, var(--card) 52%, color-mix(in srgb, var(--g-a) 34%, var(--card)) 100%) !important;}`);
  }
  // решта місць із зашитим зеленим: «Калорії»/«Вода», аватар/іконки, картка учня, анатомія, бейджі
  const th = `html[data-theme="${t}"]`;
  const gs = `html[data-skin="grad"][data-theme="${t}"][data-ui]`;
  out.push(`${th} .cw-card:not(.cw-water){--cw:${rgbOf(h, s, l - 3)} !important;}`);
  out.push(`${th} .cw-mc:not(.cw-mc-fat):not(.cw-mc-carbs){--mc:${rgbOf(h, s, dk ? l - 6 : l - 3)} !important;}`);
  out.push(`${th} .muscle-group.some{border-color:color-mix(in srgb, var(--accent) 45%, transparent) !important;}`);
  out.push(`${th} .muscle-group.all{box-shadow:inset 0 1px 0 rgba(255,255,255,.08), 0 0 16px color-mix(in srgb, var(--accent) 35%, transparent) !important;}`);
  out.push(`${th} .bd-tag{background:color-mix(in srgb, var(--g-a) 15%, transparent) !important;}`);
  out.push(`${th} .fc-lv.ok{background:var(--g-a) !important;}`);
  out.push(`${th} :is(.badge-free,.badge-new){background:color-mix(in srgb, var(--accent) 14%, transparent) !important;color:${dk ? 'var(--accent)' : 'color-mix(in srgb, var(--accent) 88%, #000)'} !important;}`);
  out.push(`${gs} .card.sd{background:linear-gradient(180deg, var(--card) 0%, var(--card) 55%, color-mix(in srgb, var(--g-a) ${dk ? 20 : 28}%, var(--card)) 100%) !important;}`);
  if (dk) {
    const base = `linear-gradient(180deg, ${hsl(h, s * 0.28, 22)}, #2a2a2d)`;
    out.push(`${th} .cw-lv:not(.on){background:${base} !important;}`);
    out.push(`${th} .cw-mc{background:${base} !important;}`);
    out.push(`${gs} :is(.ob-icon,.avatar,.yt-play){background:linear-gradient(135deg, ${hsl(h, s * 1.1, 76)} 0%, ${hsl(h, s * 0.8, 58)} 100%) !important;color:${hsl(h, 50, 10)} !important;}`);
  } else {
    const pale = hsl(h, s, 90);
    out.push(`${th} .cw-mc{background:${pale} !important;}`);
    out.push(`${gs} :is(.ob-icon,.avatar,.yt-play){background:linear-gradient(135deg, ${hsl(h, s * 1.1, 66)} 0%, ${hsl(h, s * 0.9, 52)} 100%) !important;color:#fff !important;}`);
  }
  return out;
}

// ---------- повний CSS ----------
export function buildCss(look) {
  const o = normalize(look);
  const css = [];
  ['dark', 'light'].forEach((t) => {
    const D = DEFAULTS[t];
    const P = o[t];
    const sel = `html[data-skin="grad"][data-theme="${t}"]`;
    if (!same(P.acc, D.acc)) css.push(...accentCss(t, P.acc));
    // колір градієнтів «за акцентом» залежить від --g-a, тому якщо акцент змінено, перебудовуємо й їх,
    // а решту груп - лише якщо вони відрізняються від стандартних
    const accChanged = !same(P.acc, D.acc);
    // Сяйво сторінки малюється фоном самого .page, тому на короткій сторінці воно обривалося б по низу блока.
    // Щоб краю не було, сторінка не нижча за сяйво (на екрані чату висоту не чіпаємо).
    const glowCss = (k, target) => {
      const c = P[k];
      if (c.int <= 0) return `${target}{background:none !important;}`;
      const hh = `100% ${Math.round(c.h)}px`;
      return `${target}{background:linear-gradient(180deg, transparent 0%, transparent 45%, var(--bg) 100%) top / ${hh} no-repeat, ${gradient(c, k)} top / ${hh} no-repeat !important;}`;
    };
    const pageMin = (target, c) => (c.int > 0 ? `${target}:not(.lk-pv){min-height:min(${Math.round(c.h)}px,100vh);}` : '');
    if (!same(P.page, D.page) || (accChanged && P.page.src === 'acc' && P.page.int > 0)) {
      const tg = `html[data-skin="grad"][data-theme="${t}"]:not([data-chat]) .page`;
      css.push(glowCss('page', tg));
      const m1 = pageMin(tg, P.page); if (m1) css.push(m1);
    }
    // сторінки тренувань: плеєр і вкладка «Тренування» (мають власні налаштування сяйва)
    if (!same(P.train, D.train)) {
      const tg = `html[data-skin="grad"][data-theme="${t}"]:not([data-chat]) .page:is(.wp-play,.anatomy-page)`;
      css.push(glowCss('train', tg));
      const m2 = pageMin(tg, P.train); if (m2) css.push(m2);
    }
    // сторінка вправи (відео): сяйво від низу екрана; зверху плавно зникає завдяки масці
    if (!same(P.ex, D.ex)) {
      const c = P.ex;
      const s = `${sel} .ex-page::after`;
      css.push(c.int <= 0
        ? `${s}{display:none !important;}`
        : `${s}{height:min(${Math.round(c.h)}px,100vh) !important;background:${gradient(c, 'ex')} !important;-webkit-mask-image:linear-gradient(0deg,#000 0%,#000 40%,transparent 100%);mask-image:linear-gradient(0deg,#000 0%,#000 40%,transparent 100%);}`);
    }
    if (!same(P.tile, D.tile)) {
      const c = P.tile;
      const s = `${sel} .tile::before, ${sel} .tile:has(.tile-icon[style*="--sc"])::before`;
      css.push(c.int <= 0 ? `${s}{display:none !important;}` : `${s}{display:block !important;opacity:1 !important;background:${gradient(c, 'tile')} !important;}`);
    }
    if (!same(P.list, D.list)) {
      const c = P.list;
      const s = `${sel} .list-item:not(:has(.ex-thumb))::before`;
      css.push(c.int <= 0 ? `${s}{display:none !important;}` : `${s}{display:block !important;opacity:1 !important;background:${gradient(c, 'list')} !important;}`);
    }
    // картки: підсвітка малюється фоном самої картки (її краї скруглені, тому різкої лінії немає); стара підсвітка ::after вимикається
    const cardCss = (k, targets) => {
      if (same(P[k], D[k])) return;
      const c = P[k];
      const T = targets.map((x) => `${sel} ${x}`);
      css.push(`${T.map((x) => `${x}::after`).join(',')}{display:none !important;}`);
      css.push(`${T.join(',')}{background-image:${c.int <= 0 ? 'none' : gradient(c, k)} !important;}`);
    };
    cardCss('cal', ['.cw-card.cw-cal']);
    cardCss('water', ['.cw-card.cw-water']);
    cardCss('card', ['.card:not(.cw-cal):not(.cw-water):not(.sd):not(.widget)']);
  });
  return css.join('\n');
}

// ---------- застосування ----------
export function applyLook(look = readLook()) {
  if (typeof document === 'undefined') return;
  let el = document.getElementById(STYLE_ID);
  if (!el) {
    el = document.createElement('style');
    el.id = STYLE_ID;
    document.head.appendChild(el);
  }
  el.textContent = buildCss(look);
}
