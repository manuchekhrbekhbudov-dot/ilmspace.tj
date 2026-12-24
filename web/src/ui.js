// Қисмҳои умумии намуд: акс, меъёр, рақам, қисми саҳифа, навигатсияи поён, поёнсафҳа
import { html, useState, useEffect, useRef, Portal } from './lib.js';
import { Icon } from './icons.js';
import { switchTheme, themeNow, calm } from './motion.js';
export { Icon };

export function useTheme() {
  const [t, set] = useState(themeNow());
  useEffect(() => { const f = () => set(themeNow()); addEventListener('themechange', f); return () => removeEventListener('themechange', f); }, []);
  return t;
}
export function ThemeButton({ cls = 'tool' }) {
  const t = useTheme();
  return html`<button class=${cls} onClick=${switchTheme} title="Мавзӯи торик/равшан" aria-label="Мавзӯи торик/равшан"><${Icon} n=${t === 'dark' ? 'sun' : 'moon'} /></button>`;
}

/** Нишони ILMSPACE: бом, чорчӯба ва «iLM» бо нуқтаи норинҷӣ */
export const LogoMark = () => html`<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><path d="M14 20 L32 8 L50 20" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="13" y="25" width="38" height="30" rx="6" fill="none" stroke="#fff" stroke-width="3.5"/>
  <path d="M22.5 33 a3 3 0 0 1 0 6 z" fill="#ff7e2c"/><rect x="21" y="40" width="3.5" height="9" fill="#fff"/>
  <path d="M27 33 h3.5 v12.5 h5.5 v3.5 h-9 z" fill="#fff"/><path d="M37.5 33 h3.5 l2.2 5 l2.2 -5 h3.5 v16 h-3.5 v-9 l-2.2 5 l-2.2 -5 v9 h-3.5 z" fill="#fff"/></svg>`;

// ───── Аксҳо (web/public/img): ҳар акс барои мавзӯи равшан ва торик алоҳида. Андоза, паҳноиҳои файл, маркази тугмаи кабуд
// (аз чап ва аз боло, 0–1): кадр ҳар қадар танг бошад ҳам, тугма бурида намешавад (04-data.css, .photo).
const wide = (x, y) => [1600, 1100, [1600, 900], x, y], tall = (x, y) => [1000, 1250, [1000, 500], x, y];
const PHOTO = {
  hero: [2400, 1500, [2400, 1600, 1000], .55, .6], heroP: [1200, 960, [1200, 800], .64, .51], 404: wide(.53, .57),
  w1: wide(.48, .55), w2: wide(.51, .43), w3: wide(.46, .43), w4: wide(.45, .45), w1P: tall(.46, .56), w2P: tall(.52, .41), w3P: tall(.42, .41), w4P: tall(.38, .44),
};
const set = (name, t) => PHOTO[name][2].map(w => `./img/${name}-${t}-${w}.webp?v=1 ${w}w`).join(', ');
/** Акс. phone — кадри алоҳида барои экрани танг (то `at` пиксел); eager — акси асосии саҳифа. sizes — паҳнои воқеии акс пас аз буриш */
export function Photo({ name, phone, at = 860, sizes = '100vw', small = '100vw', eager, cls = '' }) {
  const t = useTheme(); const [w, h] = PHOTO[name], [, , , x, y] = PHOTO[phone || name];
  const img = html`<img class=${'photo ' + cls} style=${`--fx:${x};--fy:${y}`} alt="" src=${`./img/${name}-${t}-${PHOTO[name][2].at(-1)}.webp?v=1`} srcset=${set(name, t)} sizes=${sizes} width=${w} height=${h} loading=${eager ? 'eager' : 'lazy'} fetchpriority=${eager ? 'high' : 'auto'} decoding="async" draggable="false" />`;
  return phone ? html`<picture><source media=${`(max-width: ${at}px)`} srcset=${set(phone, t)} sizes=${small} />${img}</picture>` : img;
}
/** Ҳафтаи курс → акси тугмаи он: 1 «<», 2 «&», 3 «%», 4 «{» */
export const weekPhoto = w => 'w' + (((Math.max(1, Number(w) || 1) - 1) % 4) + 1);

/** Меъёр: ҳар хат — як масъала. Аз 24 зиёд бошад — хати яклухт. */
export function Meter({ done = 0, total = 0, cur = -1, label }) {
  if (!total) return null;
  const full = done >= total, name = label || `${done} / ${total}`;
  if (total > 24) return html`<span class=${'bar' + (full ? ' full' : '')} role="img" aria-label=${name}><i style=${`--v:${(100 * done) / total}%`}></i></span>`;
  return html`<span class=${'meter' + (full ? ' full' : '') + (total > 12 ? ' tight' : '')} role="img" aria-label=${name}>${Array.from({ length: total }, (_, i) => html`<i class=${i < done ? 'on' : i === cur ? 'cur' : ''}></i>`)}</span>`;
}
/** Рақаме, ки бори аввал нарм ба қимати худ мерасад */
export function Num({ v }) {
  const ref = useRef(null), prev = useRef(0);
  useEffect(() => {
    const el = ref.current, to = Number(v), from = prev.current; prev.current = to;
    if (!el || !Number.isFinite(to) || from === to || calm() || document.hidden) return;
    const node = el.firstChild, dec = String(v).includes('.') ? 1 : 0, t0 = performance.now(), ms = 700; let id;
    const step = now => { const k = Math.min(1, (now - t0) / ms), e = 1 - (1 - k) ** 4; node.data = k < 1 ? (from + (to - from) * e).toFixed(dec) : String(v); if (k < 1) id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(id); node.data = String(v); };
  }, [v]);
  return html`<span class="tnum" ref=${ref}>${String(v)}</span>`;
}
/** Қисми саҳифа: хати қавӣ, сарлавҳа, амал дар рост */
export const Sec = ({ title, aside, cls = '', children, ...rest }) => html`<section class=${'sec ' + cls} ...${rest}>
  <div class="sec-h"><h2>${title}</h2>${aside ? html`<div class="aside">${aside}</div>` : ''}</div>${children}</section>`;

/** Саҳна: дар чап матни калон ва амали асосӣ, дар рост акс то канори экран. Дар телефон — акс дар боло. */
export const Stage = ({ photo, kicker, live, title, sub, children, cls = '' }) => html`<section class=${'stage ' + cls}>
  <div class="st-p" aria-hidden="true"><${Photo} name=${photo} eager sizes="(max-width: 860px) 100vw, 64vw" /></div>
  <div class="st-t">${kicker ? html`<div class=${'kicker' + (live ? ' live' : '')}>${kicker}</div>` : ''}<h1>${title}</h1>${sub ? html`<p class="lead">${sub}</p>` : ''}${children}</div></section>`;
/** Гузаришҳо: сатри паст бо чор пайванд */
export const Links = ({ items }) => html`<nav class="qlinks" aria-label="Гузаришҳо">${items.filter(Boolean).map(([h, ic, t]) => html`<a href=${h}><${Icon} n=${ic} /><span>${t}</span><${Icon} n="right" s=${16} cls="go" /></a>`)}</nav>`;

/** Логин ва парол бо ҳарфҳои калон — барои навиштан ё хондан ба касе */
export const PwCard = ({ login, password, testid }) => html`<dl class="pwcard" role="status" data-testid=${testid}><dt>Логин</dt><dd class="mono">${login}</dd><dt>Парол</dt><dd class="mono">${password}</dd></dl>`;
/** ref барои таби фаъол: рӯйхати табҳо чунон меғелад, ки ҳамон таб дар миёна дида шавад */
export const intoView = el => { const box = el?.parentElement; if (!box) return; requestAnimationFrame(() => { if (box.scrollWidth <= box.clientWidth) return; const a = el.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollTo({ left: box.scrollLeft + a.left - b.left - (b.width - a.width) / 2, behavior: calm() ? 'auto' : 'smooth' }); }); };
/** «C++ асосӣ — гурӯҳи 1»: тире ҳамеша дар охири сатр мемонад, на дар аввали сатри нав */
export const nb = s => String(s ?? '').replace(/ — /g, '\u00A0— ');
/** Калимаи дароз дар сутуни танг аз рӯи ҳиҷо мешиканад: «про-межутке», «ис-ти-ро-ҳат». Дефис танҳо ҳангоми шикастан дида мешавад */
export const shy = s => String(s ?? '').replace(/\p{L}{8,}[\p{L}?!]/gu, w => {
  let out = '', run = 0;
  for (let i = 0; i < w.length; i++) {
    out += w[i]; run++;
    if (run > 1 && w.length - i > 3 && !/[аеёиӣоуӯыэюяьъйaeiouy]/i.test(w[i + 1]) && /[аеёиӣоуӯыэюяaeiouy]/i.test(w[i + 2])) { out += '\u00AD'; run = 0; }
  }
  return out;
});

/** Амалҳои иловагӣ: тугмаи «⋯» ва рӯйхати амалҳо бо матн. Дар телефон — варақа аз поён. items: [нишона, матн, амал | пайванд, 'bad'] */
export function Menu({ label, text, items }) {
  const [at, setAt] = useState(null);
  const btn = useRef(null), box = useRef(null);
  const close = back => { setAt(null); if (back) btn.current?.focus(); };
  const open = () => { if (at) return close(true); const r = btn.current.getBoundingClientRect(), hgt = 24 + 50 * items.length, up = r.bottom + hgt > innerHeight - 70 && r.top > hgt; setAt({ right: Math.max(8, document.documentElement.clientWidth - r.right), ...(up ? { bottom: innerHeight - r.top + 6, up } : { top: r.bottom + 6 }) }); };
  useEffect(() => {
    if (!at) return;
    const all = () => [...box.current.querySelectorAll('.um-item')];
    all()[0]?.focus({ preventScroll: true });
    const key = e => {
      if (e.key === 'Escape') { e.stopPropagation(); return close(true); }
      if (e.key === 'Tab') return close();
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault(); const l = all(), i = l.indexOf(document.activeElement); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length]?.focus();
    };
    const away = () => close();
    addEventListener('keydown', key, true); addEventListener('resize', away); addEventListener('scroll', away, { passive: true });
    return () => { removeEventListener('keydown', key, true); removeEventListener('resize', away); removeEventListener('scroll', away); };
  }, [at]);
  return html`<button type="button" ref=${btn} class=${text ? 'btn sm ghost mn-b' : 'tool mn-b'} aria-haspopup="menu" aria-expanded=${at ? 'true' : 'false'} aria-label=${label} title=${label} onClick=${open}>${text ? html`${text}<${Icon} n="open" s=${16} />` : html`<${Icon} n="more" />`}</button>
    ${at && html`<${Portal}><div class="mn-bg" onClick=${() => close(true)}></div><div class=${'umenu mn' + (at.up ? ' up' : '')} role="menu" aria-label=${label} ref=${box} style=${`right:${at.right}px;${at.up ? `bottom:${at.bottom}px` : `top:${at.top}px`}`}>
      <div class="mn-h">${label}</div>
      ${items.filter(Boolean).map(([ic, t, go, tone]) => typeof go === 'string' ? html`<a class="um-item" role="menuitem" href=${go}><${Icon} n=${ic} />${t}</a>` : html`<button type="button" class=${'um-item' + (tone === 'bad' ? ' um-out' : '')} role="menuitem" onClick=${() => { close(true); go(); }}><${Icon} n=${ic} />${t}</button>`)}</div><//>`}`;
}

// ───── Навигатсия ─────
export const NAV = {
  teacher: [['#/', 'home', 'Асосӣ'], ['#/groups', 'groups', 'Гурӯҳҳо'], ['#/journal', 'journal', 'Журнал'], ['#/problems', 'problems', 'Масъалаҳо']],
  student: [['#/', 'home', 'Асосӣ'], ['#/course', 'course', 'Курс'], ['#/journal', 'journal', 'Журнал'], ['#/problems', 'problems', 'Масъалаҳо']],
  parent: [['#/', 'home', 'Асосӣ']],
};
/** Саҳифаи дохилӣ ба кадом бахш тааллуқ дорад */
const PARENT = { teacher: { g: '#/groups', course: '#/groups', live: '#/groups', report: '#/groups', template: '#/groups', cert: '#/journal', problem: '#/problems', copies: '#/' }, student: { set: '#/course', lesson: '#/course', p: '#/problems' }, parent: {} };
export function sectionOf(role, hash) {
  const r = hash.split('?')[0], seg = r.split('/')[1];
  const own = NAV[role].find(([h]) => h === r || (h !== '#/' && r.startsWith(h + '/')));
  return own ? own[0] : seg === 'profile' ? '#/profile' : PARENT[role][seg] || (r === '#' ? '#/' : r);
}
/** Навигатсияи поён (танҳо телефон) */
export function Dock({ role, hash }) {
  const items = [...NAV[role], ['#/profile', 'profile', 'Профил']];
  const k = items.findIndex(([h]) => h === sectionOf(role, hash));
  return html`<nav class="dock" aria-label="Асосӣ" style=${`--n:${items.length};--k:${Math.max(0, k)}`}>
    ${k >= 0 ? html`<span class="dock-ind" aria-hidden="true"></span>` : ''}
    ${items.map(([h, ic, t], i) => html`<a href=${h} class=${i === k ? 'on' : ''} aria-current=${i === k ? 'page' : undefined} onClick=${() => i === k && scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' })}><${Icon} n=${ic} s=${24} />${t}</a>`)}</nav>`;
}
export const Foot = () => html`<footer class="foot"><div class="foot-in"><span>© ILMSPACE CodeLab</span><span>Омӯзиши барномасозӣ бо забони тоҷикӣ</span></div></footer>`;
