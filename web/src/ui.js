// Қисмҳои умумии намуд: акс, меъёр, рақам, қисми саҳифа, навигатсияи поён, поёнсафҳа
import { html, useState, useEffect, useRef } from './lib.js';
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

// ───── Аксҳо (web/public/img): ҳар акс барои мавзӯи равшан ва торик алоҳида. Паҳноиҳо: калон, миёна, хурд.
const PHOTO = { hero: [2400, 1500, [2400, 1600, 1000]], heroP: [1200, 960, [1200, 800]], w1: [1600, 1100, [1600, 900]], w2: [1600, 1100, [1600, 900]], w3: [1600, 1100, [1600, 900]], w4: [1600, 1100, [1600, 900]], 404: [1600, 1100, [1600, 900]] };
const set = (name, t) => PHOTO[name][2].map(w => `./img/${name}-${t}-${w}.webp?v=1 ${w}w`).join(', ');
/** Акс. phone — кадри алоҳида барои телефон; eager — акси асосии саҳифа */
export function Photo({ name, phone, sizes = '100vw', eager, cls = '' }) {
  const t = useTheme(); const [w, h] = PHOTO[name];
  const img = html`<img class=${'photo ' + cls} alt="" src=${`./img/${name}-${t}-${PHOTO[name][2].at(-1)}.webp?v=1`} srcset=${set(name, t)} sizes=${sizes} width=${w} height=${h} loading=${eager ? 'eager' : 'lazy'} fetchpriority=${eager ? 'high' : 'auto'} decoding="async" draggable="false" />`;
  return phone ? html`<picture><source media="(max-width: 860px)" srcset=${set(phone, t)} sizes="100vw" />${img}</picture>` : img;
}
/** Ҳафтаи курс → акси тугмаи он: 1 «<», 2 «&», 3 «%», 4 «{» */
export const weekPhoto = w => 'w' + (((Math.max(1, Number(w) || 1) - 1) % 4) + 1);

/** Меъёр: ҳар хат — як масъала. Аз 24 зиёд бошад — хати яклухт. */
export function Meter({ done = 0, total = 0, cur = -1, label }) {
  if (!total) return null;
  const full = done >= total, name = label || `${done} / ${total}`;
  if (total > 24) return html`<span class=${'bar' + (full ? ' full' : '')} role="img" aria-label=${name}><i style=${`--v:${(100 * done) / total}%`}></i></span>`;
  return html`<span class=${'meter' + (full ? ' full' : '')} role="img" aria-label=${name}>${Array.from({ length: total }, (_, i) => html`<i class=${i < done ? 'on' : i === cur ? 'cur' : ''}></i>`)}</span>`;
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
