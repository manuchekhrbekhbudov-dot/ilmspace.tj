// Ҳаракат: гузариши мавзӯъ ва саҳифа, таваҷҷуҳи нарми тугма. Ҳама чиз бо prefers-reduced-motion хомӯш мешавад.
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
export const themeNow = () => (root.dataset.theme === 'dark' ? 'dark' : 'light');
const classic = () => root.classList.contains('classic');   // саҳифаи масъала: намуди пештара, бе ҳаракатҳои нав
const paintBar = () => document.querySelector('meta[name=theme-color]')?.setAttribute('content', themeNow() === 'dark' ? '#0B0B0C' : '#FFFFFF');

let busy = false;
/** Равшан ↔ торик: аввал аксҳои мавзӯи нав тайёр мешаванд, баъд тамоми саҳифа нарм иваз мешавад */
export async function switchTheme() {
  if (busy) return; busy = true;
  const from = themeNow(), to = from === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme3', to); } catch {}
  const shots = [...document.querySelectorAll('img.photo')].filter(i => { const r = i.getBoundingClientRect(); return i.currentSrc && r.bottom > 0 && r.top < innerHeight; });
  await Promise.race([Promise.allSettled(shots.map(i => { const n = new Image(); n.src = i.currentSrc.replace(`-${from}-`, `-${to}-`); return n.decode(); })), new Promise(r => setTimeout(r, 600))]);
  const apply = () => { root.dataset.theme = to; paintBar(); dispatchEvent(new Event('themechange')); };
  const done = () => { busy = false; root.classList.remove('theming'); };
  if (calm() || classic()) { apply(); return done(); }
  root.classList.add('theming');
  if (document.startViewTransition) document.startViewTransition(() => { apply(); return new Promise(r => setTimeout(r, 40)); }).finished.then(done, done);
  else { apply(); setTimeout(done, 420); }
}

/** Қисме, ки ҳангоми ҳаракати саҳифа аз поён мебарояд, як бор нарм пайдо мешавад. Дар асл он ҳамеша намоён аст
 *  (чоп, экранхон, браузери кӯҳна) — ҳаракат танҳо дар лаҳзаи ба экран расидан иҷро мешавад. */
const REVEAL = '.sec, .wk, .ptopic, .epart, .qlinks, .child';
function startReveal() {
  if (!('IntersectionObserver' in window)) return;
  const waiting = new WeakSet();   // қисмҳое, ки бори аввал берун аз экран буданд
  const io = new IntersectionObserver(list => list.forEach(({ target: el, isIntersecting }) => {
    if (!isIntersecting) return waiting.add(el);
    io.unobserve(el);
    if (waiting.has(el) && !calm()) el.animate([{ opacity: 0, transform: 'translateY(20px)' }, { opacity: 1, transform: 'none' }], { duration: 550, easing: 'cubic-bezier(.22, 1, .36, 1)' });
  }), { rootMargin: '0px 0px 16px' });
  const add = n => { if (n.nodeType !== 1) return; if (n.matches(REVEAL)) io.observe(n); else n.querySelectorAll(REVEAL).forEach(el => el.parentElement.closest(REVEAL) || io.observe(el)); };
  const app = document.getElementById('app');
  add(app); new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(add))).observe(app, { childList: true, subtree: true });
}

export function startMotion() {
  paintBar(); startReveal();
  document.addEventListener('touchstart', () => {}, { passive: true });   // iPhone: бе ин ҳолати «пахш» (:active) дида намешавад
  // Чоп ҳамеша дар мавзӯи равшан — ранги сиёҳ коғазро пур намекунад
  let dark = false;
  addEventListener('beforeprint', () => { dark = themeNow() === 'dark'; if (dark) root.dataset.theme = 'light'; });
  addEventListener('afterprint', () => { if (dark) root.dataset.theme = 'dark'; });
  const onScroll = () => root.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  // Тугмаи асосӣ каме ба тарафи курсор майл мекунад (ҳадди аксар 3px)
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let cur = null, id = 0;
    addEventListener('pointermove', e => {
      if (id) return;
      id = requestAnimationFrame(() => {
        id = 0; const b = e.target.closest?.('.btn.lg'); if (cur && cur !== b) cur.style.translate = ''; cur = b;
        if (!b || calm() || classic()) return;
        const r = b.getBoundingClientRect(); b.style.translate = `${(((e.clientX - r.left) / r.width - 0.5) * 6).toFixed(1)}px ${(((e.clientY - r.top) / r.height - 0.5) * 4).toFixed(1)}px`;
      });
    }, { passive: true });
  }
}
