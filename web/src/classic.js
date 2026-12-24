// Дар компютер ду намуд ҳаст: нав (styles.css) ва пештара (classic.css — саҳифаи ҳалли масъала). Ҳамеша танҳо якеаш фаъол аст.
// Ҳарду <link>-ро index.html мегузорад: намуди хомӯш media="not all" дорад — он пешакӣ, бе халал ба саҳифа, бор мешавад.
import { html, useState, useEffect, useLayoutEffect, Loading } from './lib.js';

const css = document.getElementById('css'), old = document.getElementById('css-classic');
const subs = new Set();
let boot = old?.media === 'all', open = 0, look = boot ? 'classic' : 'new';   // new | classic | wait — намуди нав лозим аст, вале CSS-и он ҳанӯз нарасидааст

const loaded = link => { try { return !!link.sheet?.cssRules.length; } catch { return false; } };   // агар файл нарасад, Chrome ҷадвали холӣ медиҳад
/** Интизори CSS. Агар интернет канда шуда бошад, файл аз нав гирифта мешавад (бо ҳамон суроға браузер аз нав намегирад, барои ҳамин #рақам). Бармегардонад: бекор кардан */
function whenLoaded(link, done) {
  let t;
  const check = () => { if (!loaded(link)) return false; stop(); done(); return true; };
  const retry = ms => { clearTimeout(t); t = setTimeout(() => { if (!check()) { link.href = link.href.split('#')[0] + '#' + Date.now(); retry(15000); } }, ms); };
  const failed = () => retry(2000);
  const stop = () => { clearTimeout(t); link.removeEventListener('load', check); link.removeEventListener('error', failed); };
  link.addEventListener('load', check); link.addEventListener('error', failed);
  if (!check()) retry(link.sheet ? 0 : 15000);
  return stop;
}
function sync() {
  const next = boot || open ? 'classic' : look !== 'new' && !loaded(css) ? 'wait' : 'new';
  if (next === look) return;
  look = next;
  if (next === 'wait') whenLoaded(css, sync);
  else {
    // Рӯйхати media-и худи ҷадвал иваз мешавад, на атрибути <link>: Safari ҳангоми иваз шудани атрибут файлро аз нав мегирад ва саҳифа як лаҳза бе CSS мемонад
    old.sheet.media.mediaText = next === 'classic' ? 'all' : 'not all'; css.sheet && (css.sheet.media.mediaText = next === 'classic' ? 'not all' : 'all');
    document.documentElement.classList.toggle('classic', next === 'classic');
  }
  subs.forEach(f => f(look));
}
/** Намуди ҳозира: new | classic | wait */
export function useLook() {
  const [v, set] = useState(look);
  useLayoutEffect(() => { subs.add(set); set(look); return () => subs.delete(set); }, []);
  return v;
}
/** Агар сайт рост дар саҳифаи масъала кушода шавад, index.html аввал намуди пештараро мегузорад. Вақте маълум шуд, ки корбар кист, ин тамом */
export function bootDone() { boot = false; sync(); }

/** Шрифти намуди пештара дар вақти холӣ пешакӣ бор мешавад — ҳангоми кушодани масъала матн «намеҷаҳад» */
export function warmClassic() {
  const go = () => ['400', '600', '700'].forEach(w => document.fonts?.load(`${w} 16px "Inter Static"`, 'aя').catch(() => {}));
  const t = setTimeout(() => (window.requestIdleCallback || setTimeout)(go), 2500);
  return () => clearTimeout(t);
}

/** Он чи дар дохили ин аст, бо намуди пештара нишон дода мешавад */
export function Classic({ children }) {
  const [ready, setReady] = useState(() => loaded(old));
  useEffect(() => ready ? undefined : whenLoaded(old, () => setReady(true)), [ready]);
  useLayoutEffect(() => {
    if (!ready) return;
    open++; sync();
    return () => { open--; sync(); };
  }, [ready]);
  return ready ? children : html`<${Loading} />`;
}
