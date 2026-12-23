// Ҳаракат: гузариши мавзӯъ ва саҳифа, таваҷҷуҳи нарми тугма. Ҳама чиз бо prefers-reduced-motion хомӯш мешавад.
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
export const themeNow = () => (root.dataset.theme === 'dark' ? 'dark' : 'light');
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
  if (calm()) { apply(); return done(); }
  root.classList.add('theming');
  if (document.startViewTransition) document.startViewTransition(() => { apply(); return new Promise(r => setTimeout(r, 40)); }).finished.then(done, done);
  else { apply(); setTimeout(done, 420); }
}

export function startMotion() {
  paintBar();
  const onScroll = () => root.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  // Тугмаи асосӣ каме ба тарафи курсор майл мекунад (ҳадди аксар 3px)
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let cur = null, id = 0;
    addEventListener('pointermove', e => {
      if (id) return;
      id = requestAnimationFrame(() => {
        id = 0; const b = e.target.closest?.('.btn.lg'); if (cur && cur !== b) cur.style.translate = ''; cur = b;
        if (!b || calm()) return;
        const r = b.getBoundingClientRect(); b.style.translate = `${(((e.clientX - r.left) / r.width - 0.5) * 6).toFixed(1)}px ${(((e.clientY - r.top) / r.height - 0.5) * 4).toFixed(1)}px`;
      });
    }, { passive: true });
  }
}
