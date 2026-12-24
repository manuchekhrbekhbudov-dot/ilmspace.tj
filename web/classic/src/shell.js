// Сарлавҳаи сайт (нишона, меню, ҳисоб, мавзӯъ, насб) ва огоҳии пароли намоишӣ
import { html, useState, useEffect, api, useEvents, toast, toggleTheme } from './lib.js';
import { useInstall } from './install.js';

export function useOnline() {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => { const a = () => setOn(true), b = () => setOn(false); addEventListener('online', a); addEventListener('offline', b); return () => { removeEventListener('online', a); removeEventListener('offline', b); }; }, []);
  return on;
}
// Устод: шумораи шогирдони блокшуда дар ҳама саҳифаҳо (ба саҳифаи асосӣ мебарад)
function BlockedBadge() {
  const [n, setN] = useState(0);
  const load = () => api('/api/teacher/alerts').then(r => setN(r.blocked.length)).catch(() => {});
  useEffect(() => { load(); }, []);
  useEvents(ev => { if (ev.type === 'exam') load(); });
  if (!n) return null;
  return html`<a class="alertpill" href="#/" title="Шогирдони блокшуда — пахш кунед" onClick=${() => setTimeout(() => document.querySelector('.blockpanel')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150)}>⛔ ${n} блок</a>`;
}

function InstallButton() {
  const { can, go, help, close } = useInstall();
  if (!can) return null;
  return html`<button class="btn installbtn" onClick=${go} title="Сайтро мисли барнома насб кунед">📲 Насб кун</button>
    ${help && html`<div class="modal-bg" onClick=${close}><div class="modal" role="dialog" aria-label="Насб кун"><h2>📲 Насб дар iPhone</h2>
      <ol class="installsteps"><li>Дар поён тугмаи <b>«Мубодила» ⬆</b>-ро пахш кунед.</li><li><b>«Ба экрани асосӣ илова кунед»</b>-ро интихоб кунед.</li><li><b>«Илова»</b>-ро пахш кунед — нишони ILMSPACE дар экран пайдо мешавад.</li></ol>
      <button class="btn p" onClick=${close}>Фаҳмидам</button></div></div>`}`;
}

// Нишони ILMSPACE: бом, чорчӯба ва «iLM» бо нуқтаи норинҷӣ
export const LogoMark = () => html`<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M14 20 L32 8 L50 20" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="13" y="25" width="38" height="30" rx="6" fill="none" stroke="#fff" stroke-width="3.5"/>
  <path d="M22.5 33 a3 3 0 0 1 0 6 z" fill="#ff7e2c"/><rect x="21" y="40" width="3.5" height="9" fill="#fff"/>
  <path d="M27 33 h3.5 v12.5 h5.5 v3.5 h-9 z" fill="#fff"/><path d="M37.5 33 h3.5 l2.2 5 l2.2 -5 h3.5 v16 h-3.5 v-9 l-2.2 5 l-2.2 -5 v9 h-3.5 z" fill="#fff"/></svg>`;

export function Header({ user, hash, onLogout, judge, storage }) {
  const online = useOnline();
  const [menu, setMenu] = useState(false);
  const nav = user.role === 'parent' ? [['#/', '🏠 Асосӣ']] : user.role === 'teacher'
    ? [['#/', '🏠 Асосӣ'], ['#/groups', '👥 Гурӯҳҳо'], ['#/journal', '📒 Журнал'], ['#/problems', '📚 Масъалаҳо']]
    : [['#/', '🏠 Асосӣ'], ['#/course', '📅 Курс'], ['#/journal', '⭐ Журнал'], ['#/problems', '📚 Масъалаҳо']];
  const route = hash.split('?')[0];
  const home = route === '#/' || route === '#';
  useEffect(() => { setMenu(false); }, [hash]);
  const initial = (user.name || '?').trim().charAt(0).toUpperCase();
  return html`<header class="top">
    <a class="logo" href="#/" aria-label="ILMSPACE CodeLab" onClick=${() => scrollTo({ top: 0, behavior: 'smooth' })}><${LogoMark} /><span class="lw">ILM<b>SPACE</b></span><span class="lsub">CodeLab</span></a>
    <nav class="nav" aria-label="Асосӣ">${nav.map(([h, t]) => html`<a href=${h} class=${route === h ? 'on' : ''}>${t}</a>`)}</nav>
    <div class="spacer"></div>
    ${!online && html`<span class="net" role="status"><span class="long">Интернет нест — код дар дастгоҳ нигоҳ дошта мешавад</span><span class="short">Офлайн</span></span>`}
    ${user.role === 'teacher' && judge && !judge.ok && html`<span class="net" title=${judge.reason}>Санҷанда танзим нашудааст</span>`}
    ${user.role === 'teacher' && storage?.ephemeral && html`<span class="net" title=${storage.lastError || 'Дар Render DATABASE_URL-ро гузоред (README)'}>${storage.mode === 'invalid' ? 'DATABASE_URL нодуруст — маълумот муваққатӣ' : 'Маълумот муваққатӣ аст'}</span>`}
    ${user.role === 'teacher' && storage?.mode === 'postgres' && storage.lastError && html`<span class="net" title=${storage.lastError}>Нусха ба база нарафт</span>`}
    ${user.role === 'teacher' && judge?.ok && judge.warning && html`<span class="net" title=${judge.warning}>Санҷандаи маҳаллӣ бе ҷудокунӣ</span>`}
    ${user.role === 'teacher' && html`<${BlockedBadge} />`}
    ${!home && html`<a class="homebtn" href="#/" aria-label="Ба саҳифаи асосӣ">🏠</a>`}
    <span class="hdesk"><${InstallButton} />
      <button class="btn ghost icon-btn" onClick=${toggleTheme} title="Мавзӯи торик/равшан" aria-label="Мавзӯи торик/равшан"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg></button></span>
    <button class="userpill" onClick=${() => setMenu(!menu)} aria-expanded=${menu ? 'true' : 'false'} title="Ҳисоби ман"><span class="avatar" aria-hidden="true">${initial}</span><span class="uinfo"><b class="uname">${user.name}</b><small>${user.role === 'teacher' ? 'устод' : user.role === 'parent' ? 'волидон' : 'шогирд'} · ${user.login}</small></span><span class="uchev" aria-hidden="true">▾</span></button>
    ${menu && html`<div class="umenu-bg" onClick=${() => setMenu(false)}></div><div class="umenu" role="menu">
      <div class="um-head"><span class="avatar big">${initial}</span><div><b>${user.name}</b><small>${user.role === 'teacher' ? 'устод' : user.role === 'parent' ? 'волидон' : 'шогирд'} · ${user.login}</small></div></div>
      <a class="um-item" href="#/profile">⚙️ Танзимот, забон ва парол</a>
      <button class="um-item" onClick=${toggleTheme}>🌓 Торик / равшан</button>
      <div class="um-inst"><${InstallButton} /></div>
      <button class="um-item um-out" onClick=${onLogout}>🚪 Баромад</button>
    </div>`}
  </header>`;
}

// Ҳисоб бо пароли намоишии оммавӣ («ilmspace»): ҳар кас метавонад ворид шавад — фавран иваз кунед
export function WeakPassword({ me, onSaved }) {
  const [a, setA] = useState(''); const [b, setB] = useState('');
  const [err, setErr] = useState(null); const [busy, setBusy] = useState(false);
  const save = async e => {
    e.preventDefault(); setErr(null);
    if (a.length < 8) return setErr('Пароли нав бояд ҳадди ақал 8 аломат бошад.');
    if (a !== b) return setErr('Ду парол якхела нестанд. Боз як бор нависед.');
    setBusy(true);
    try { const r = await api('/api/me', { method: 'PUT', body: { current_password: 'ilmspace', new_password: a } }); onSaved(r.user); toast('✓ Пароли нав гузошта шуд. Онро дар хотир нигоҳ доред.'); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return html`<div class="weakpw" role="alert"><form class="weakpw-in" onSubmit=${save} noValidate>
    <div class="weakpw-t">⚠️ Пароли шумо <b>ilmspace</b> аст — онро ҳама медонанд!</div>
    <div class="weakpw-s">Ин пароли намоишӣ дар интернет навишта шудааст. Ҳар кас метавонад бо ҳисоби <b>${me.login}</b> ворид шавад${me.role === 'teacher' ? ' ва, масалан, блоки имтиҳонро бардорад' : ''}. Ҳозир пароли нав гузоред:</div>
    <div class="row">
      <input class="i" type="password" autocomplete="new-password" placeholder="Пароли нав (8+ аломат)" aria-label="Пароли нав" value=${a} onInput=${e => setA(e.target.value)} />
      <input class="i" type="password" autocomplete="new-password" placeholder="Боз як бор" aria-label="Пароли нав боз як бор" value=${b} onInput=${e => setB(e.target.value)} />
      <button class="btn p" disabled=${busy}>Нигоҳ дор</button>
    </div>
    ${err && html`<div class="err">${err}</div>`}
  </form></div>`;
}
