// «Насб кун»: сайтро мисли барнома дар телефон ё компютер насб кардан. Ҳолат барои ҳар ду намуди сайт як аст.
import { useState, useEffect } from 'preact/hooks';

let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; dispatchEvent(new Event('codelab-installable')); });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
/** can — тугмаро нишон додан лозим аст; go — насб; help — дар iPhone роҳнамо кушода аст */
export function useInstall() {
  const [, force] = useState(0);
  const [help, setHelp] = useState(false);
  useEffect(() => { const f = () => force(x => x + 1); addEventListener('codelab-installable', f); addEventListener('appinstalled', f); return () => { removeEventListener('codelab-installable', f); removeEventListener('appinstalled', f); }; }, []);
  const go = async () => { if (installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch {} installEvt = null; force(x => x + 1); } else setHelp(true); };
  return { can: !standalone() && (!!installEvt || isIOS), go, help, close: () => setHelp(false) };
}
