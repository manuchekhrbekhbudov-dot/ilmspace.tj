import { html, render, useState, useEffect, useRef, api, connectEvents, disconnectEvents, Loading, Modal, store, useEvents, toast } from './lib.js';
import { Icon, Photo, Dock, Foot, Sec, ThemeButton, LogoMark, useTheme, NAV, sectionOf } from './ui.js';
import { switchTheme, startMotion, themeNow } from './motion.js';
import { Workspace } from './workspace.js';
import { StudentHome, ProblemsList, StudentLesson } from './student.js';
import { TeacherHome, GroupsPage, GroupPage, Report, StudentProgress } from './teacher.js';
import { LiveLesson, ProjectorScreen } from './live.js';
import { ProblemEditor, TemplateEditor } from './authoring.js';
import { CourseMap, SetPage, VIOL } from './course.js';
import { Journal, TeacherJournals } from './journal.js';
import { LANGS, getLang, setLang, startI18n, tr } from './i18n.js';
import { CertificatePage, CopiesPage, TelegramCard } from './extras.js';
import { ParentHome, TeacherAccounts } from './parent.js';

function useHash() {
  const [h, setH] = useState(location.hash || '#/');
  useEffect(() => { const f = e => { try { const old = new URL(e.oldURL).hash || '#/'; if (old.split('?')[0] !== (location.hash || '#/').split('?')[0]) window.__prevHash = old; } catch {} setH(location.hash || '#/'); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return h;
}
function useOnline() {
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
  useEffect(() => { document.documentElement.classList.toggle('has-alert', n > 0); return () => document.documentElement.classList.remove('has-alert'); }, [n > 0]);
  if (!n) return null;
  return html`<a class="alertpill" href="#/" title="Шогирдони блокшуда — пахш кунед" onClick=${() => setTimeout(() => document.querySelector('.blockpanel')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150)}><${Icon} n="ban" s=${16} />${n}<span class="ap-t">блок</span></a>`;
}

// «Насб кун»: сайтро мисли барнома дар телефон ё компютер насб кардан
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; dispatchEvent(new Event('codelab-installable')); });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
function InstallButton({ row }) {
  const [, force] = useState(0);
  const [help, setHelp] = useState(false);
  useEffect(() => { const f = () => force(x => x + 1); addEventListener('codelab-installable', f); addEventListener('appinstalled', f); return () => { removeEventListener('codelab-installable', f); removeEventListener('appinstalled', f); }; }, []);
  if (standalone() || (!installEvt && !isIOS)) return null;
  const go = async () => { if (installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch {} installEvt = null; force(x => x + 1); } else setHelp(true); };
  return html`<button class=${row ? 'um-item' : 'btn installbtn'} role=${row ? 'menuitem' : undefined} onClick=${go} title="Сайтро мисли барнома насб кунед"><${Icon} n="mobile" />Насб кун</button>
    ${help && html`<${Modal} title="Насб дар iPhone" onClose=${() => setHelp(false)}>
      <ol class="installsteps"><li>Дар поён тугмаи <b>«Мубодила»</b>-ро пахш кунед.</li><li><b>«Ба экрани асосӣ илова кунед»</b>-ро интихоб кунед.</li><li><b>«Илова»</b>-ро пахш кунед — нишони ILMSPACE дар экран пайдо мешавад.</li></ol>
      <button class="btn p" onClick=${() => setHelp(false)}>Фаҳмидам</button><//>`}`;
}
// Интихоби забон: ТҶ / RU / EN
const LangSwitch = () => html`<div class="langsw" role="group" aria-label="Забон / Язык / Language" data-noi18n>${LANGS.map(([k, short, full]) => html`<button class=${'lang' + (getLang() === k ? ' on' : '')} aria-pressed=${getLang() === k ? 'true' : 'false'} title=${full} onClick=${() => getLang() !== k && setLang(k)}>${short}</button>`)}</div>`;
const Logo = ({ onClick }) => html`<a class="logo" href="#/" aria-label="ILMSPACE CodeLab" onClick=${onClick}><${LogoMark} /><span class="lw">ILMSPACE</span><span class="lsub">CodeLab</span></a>`;
const ROLE = { teacher: 'устод', parent: 'волидон', student: 'шогирд' };

function Header({ user, hash, onLogout, judge, storage }) {
  const online = useOnline();
  const [menu, setMenu] = useState(false);
  const theme = useTheme();
  const nav = NAV[user.role], here = sectionOf(user.role, hash);
  const route = hash.split('?')[0];
  const home = route === '#/' || route === '#';
  const T = user.role === 'teacher';
  useEffect(() => { setMenu(false); }, [hash]);
  // Меню: Escape мепӯшад, тирҳо байни бандҳо мегарданд
  const menuBox = useRef(null);
  useEffect(() => {
    if (!menu) return;
    const key = e => {
      if (e.key === 'Escape') { setMenu(false); document.querySelector('.userpill')?.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault(); const all = [...menuBox.current.querySelectorAll('.um-item, .btn')], i = all.indexOf(document.activeElement);
      all[(i + (e.key === 'ArrowDown' ? 1 : i < 0 ? 0 : -1) + all.length) % all.length]?.focus();
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, [menu]);
  // Хати зери бахши ҳозира ба ҷои нав мелағжад
  const navBox = useRef(null);
  useEffect(() => {
    // Бори аввал бе ҳаракат меистад; баъд ба ҷои нав мелағжад
    const put = () => { const ind = navBox.current?.querySelector('.nav-ind'), a = navBox.current?.querySelector('a.on'); if (!ind) return; if (a && !ind.classList.contains('on')) { ind.style.transition = 'none'; requestAnimationFrame(() => requestAnimationFrame(() => { ind.style.transition = ''; })); } ind.classList.toggle('on', !!a); if (a) { ind.style.setProperty('--x', a.offsetLeft + 'px'); ind.style.setProperty('--w', a.offsetWidth); } };
    put(); addEventListener('resize', put); document.fonts?.ready.then(put); const t = setTimeout(put, 120);
    return () => { removeEventListener('resize', put); clearTimeout(t); };
  }, [here]);
  const initial = (user.name || '?').trim().charAt(0).toUpperCase();
  const sys = [
    !online && html`<span class="net" role="status"><${Icon} n="offline" s=${16} /><span class="long">Интернет нест — код дар дастгоҳ нигоҳ дошта мешавад</span><span class="short">Офлайн</span></span>`,
    T && judge && !judge.ok && html`<span class="net" title=${judge.reason}><${Icon} n="alert" s=${16} />Санҷанда танзим нашудааст</span>`,
    T && storage?.ephemeral && html`<span class="net" title=${storage.lastError || 'Дар Render DATABASE_URL-ро гузоред (README)'}><${Icon} n="alert" s=${16} />${storage.mode === 'invalid' ? 'DATABASE_URL нодуруст — маълумот муваққатӣ' : 'Маълумот муваққатӣ аст'}</span>`,
    T && storage?.mode === 'postgres' && storage.lastError && html`<span class="net" title=${storage.lastError}><${Icon} n="alert" s=${16} />Нусха ба база нарафт</span>`,
    T && judge?.ok && judge.warning && html`<span class="net" title=${judge.warning}><${Icon} n="alert" s=${16} />Санҷандаи маҳаллӣ бе ҷудокунӣ</span>`,
  ].filter(Boolean);
  return html`<header class="top"><div class="top-in">
    <${Logo} onClick=${() => scrollTo({ top: 0, behavior: 'smooth' })} />
    <nav class="nav" aria-label="Асосӣ" ref=${navBox}>${nav.map(([h, , t]) => html`<a href=${h} class=${here === h ? 'on' : ''} aria-current=${here === h ? 'page' : undefined}>${t}</a>`)}<span class="nav-ind" aria-hidden="true"></span></nav>
    <div class="spacer"></div>
    ${T && html`<${BlockedBadge} />`}
    ${!home && html`<a class="homebtn tool" href="#/" aria-label="Ба саҳифаи асосӣ"><${Icon} n="home" /></a>`}
    <span class="hdesk"><${InstallButton} /><${ThemeButton} /></span>
    <button class="userpill" onClick=${() => setMenu(!menu)} aria-expanded=${menu ? 'true' : 'false'} aria-haspopup="menu" title="Ҳисоби ман"><span class="avatar" aria-hidden="true">${initial}</span><span class="uinfo"><b class="uname">${user.name}</b></span><span class="uchev" aria-hidden="true"><${Icon} n="open" s=${16} /></span></button>
    ${menu && html`<div class="umenu-bg" onClick=${() => setMenu(false)}></div><div class="umenu" role="menu" ref=${menuBox}>
      <div class="um-head"><span class="avatar big" aria-hidden="true">${initial}</span><div><b>${user.name}</b><small>${ROLE[user.role]} · ${user.login}</small></div></div>
      <a class="um-item" role="menuitem" href="#/profile"><${Icon} n="settings" />Танзимот, забон ва парол</a>
      <button class="um-item" role="menuitem" onClick=${switchTheme}><${Icon} n=${theme === 'dark' ? 'sun' : 'moon'} />Торик / равшан</button>
      <div class="um-inst"><${InstallButton} row /></div>
      <button class="um-item um-out" role="menuitem" onClick=${onLogout}><${Icon} n="logout" />Баромад</button>
    </div>`}
  </div>${sys.length ? html`<div class="sysbar">${sys}</div>` : ''}</header>`;
}

function Auth({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', login: '', password: '' });
  const [err, setErr] = useState(null); const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [sent, setSent] = useState(null);
  const go = m => { setMode(m); setErr(null); setSent(null); };
  const submit = async e => {
    e.preventDefault(); setErr(null);
    const reg = mode !== 'login';
    if (reg && f.name.trim().length < 2) return setErr('Ном ва насабро нависед.');
    if (!f.login.trim()) return setErr('Логинро нависед.');
    if (!f.password) return setErr('Паролро нависед.');
    setBusy(true);
    try {
      if (mode === 'teacher') { await api('/api/register-teacher', { method: 'POST', body: f }); setSent(f.name.trim()); setF({ name: '', login: '', password: '' }); return; }
      const r = await api(mode === 'login' ? '/api/login' : '/api/register', { method: 'POST', body: f }); onAuth(r.user); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  const reg = mode !== 'login';
  return html`<div class="auth">
    <div class="auth-bg" aria-hidden="true"><${Photo} name="hero" phone="heroP" eager sizes="(max-width: 860px) 100vw, 82vw" /></div>
    <header class="auth-top"><${Logo} /><div class="spacer"></div><${LangSwitch} /><${ThemeButton} /></header>
    <section class="auth-l">
      <h1>Барномасозиро бо C++ дар як ҷо омӯзед</h1>
      <p class="lead">Дарсҳо, масъалаҳо, имтиҳонҳо ва журнал — барои шогирд ва устоди маркази ilmspace.tj.</p>
    </section>
    <main class="auth-r">
      <div class="seg auth-seg">
        <button class=${mode === 'login' ? 'on' : ''} onClick=${() => go('login')}>Ворид шав</button>
        <button class=${mode === 'register' ? 'on' : ''} onClick=${() => go('register')}>Шогирд</button>
        <button class=${mode === 'teacher' ? 'on' : ''} onClick=${() => go('teacher')}>Устод</button>
      </div>
      <div class="auth-box" key=${mode}>
        <h2>${mode === 'login' ? 'Хуш омадед' : mode === 'teacher' ? 'Сабти номи устод' : 'Сабти ном'}</h2>
        <p class="muted">${mode === 'login' ? 'Барои идома ба ҳисоби худ ворид шавед' : mode === 'teacher' ? 'Пас аз сабти ном устоди асосӣ дархостро тасдиқ мекунад' : 'Ҳисоби нави шогирд созед — 1 дақиқа'}</p>
        ${sent && html`<div class="notice ok" role="status"><b>Дархост фиристода шуд, ${sent}!</b><br />Устоди асосӣ онро тасдиқ мекунад. Баъд бо ҳамин логин ва парол «Ворид шав»-ро пахш кунед.</div>`}
        <form class="form" onSubmit=${submit} noValidate>
          ${reg && html`<label class="f">Ном ва насаб<input class="i" autocomplete="name" value=${f.name} onInput=${e => setF({ ...f, name: e.target.value })} placeholder="Ном ва насаби худ" /></label>`}
          <label class="f">Логин<input class="i" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck=${false} value=${f.login} onInput=${e => setF({ ...f, login: e.target.value })} placeholder=${reg ? 'масалан: манучер' : 'логини шумо'} /></label>
          <label class="f">Парол<span class="fld"><input class="i" type=${showPw ? 'text' : 'password'} autocomplete=${reg ? 'new-password' : 'current-password'} value=${f.password} onInput=${e => setF({ ...f, password: e.target.value })} placeholder=${reg ? 'Парол нависед' : ''} /><button type="button" class="eye" onClick=${() => setShowPw(v => !v)} aria-pressed=${showPw ? 'true' : 'false'} aria-label="Паролро нишон деҳ"><${Icon} n=${showPw ? 'eye-off' : 'eye'} /></button></span>
            ${reg && html`<span class="hint">Парол — на кам аз 8 ҳарф.</span>`}</label>
          ${err && html`<div class="err" role="alert"><${Icon} n="alert" s=${16} />${err}</div>`}
          <button class="btn p lg full" disabled=${busy}>${busy ? html`<span class="spin"></span>` : ''}${mode === 'login' ? 'Ворид шудан' : mode === 'teacher' ? 'Дархост фирист' : 'Сабти ном кун'}<${Icon} n="login" cls="enter" /></button>
          ${mode === 'login' ? html`<div class="auth-alt">Ҳисоб надоред? <a href="#" onClick=${e => { e.preventDefault(); go('register'); }}>Сабти ном</a></div>`
            : mode === 'teacher' ? '' : html`<div class="hint">Пас аз сабти ном логини худро ба устод гӯед ё рамзи даъвати гурӯҳро ворид кунед.</div>`}
        </form>
      </div>
    </main>
    <footer class="auth-foot"><ul><li>745 масъала аз осон то душвор</li><li>Санҷиши худкор — натиҷа дар чанд сония</li><li>Журнал, баҳо ва пешрафт дар як ҷо</li></ul>
      <small>© ILMSPACE CodeLab · Омӯзиши барномасозӣ бо забони тоҷикӣ</small></footer>
  </div>`;
}

/** Як қисми танзимот: дар чап ном ва шарҳ, дар рост — худи танзим */
const Setting = ({ title, note, children }) => html`<section class="setrow"><div class="set-l"><h2>${title}</h2>${note && html`<p>${note}</p>`}</div><div class="set-r">${children}</div></section>`;
function Profile({ me, onSaved }) {
  const [f, setF] = useState({ name: me.name, login: me.login, new_password: '', current_password: '' });
  const [msg, setMsg] = useState(null); const [err, setErr] = useState(null); const [busy, setBusy] = useState(false);
  const theme = useTheme();
  const demo = me.login === 'ustod' || me.login === 'shogird' || me.login === 'begona';
  const save = async e => {
    e.preventDefault(); setErr(null); setMsg(null);
    if (!f.current_password) return setErr('Пароли ҳозираро нависед.');
    setBusy(true);
    try { const r = await api('/api/me', { method: 'PUT', body: f }); onSaved(r.user); setF({ ...f, new_password: '', current_password: '' }); setMsg(`Захира шуд. Акнун бо логини «${r.user.login}» ворид мешавед.`); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return html`<div class="page profile">
    <header class="ph"><div><div class="kicker"><span>${ROLE[me.role]}</span><span data-noi18n>${me.login}</span></div><h1>Ҳисоби ман</h1></div></header>
    ${demo && html`<div class="notice warn">Ин ҳисоби намоишӣ аст ва пароли онро ҳама медонанд. Логин ва паролро ба худатон иваз кунед — гурӯҳҳо ва дарсҳо ҳамроҳи ҳисоб мемонанд.</div>`}
    <${Setting} title="Забони сайт" note="Ҳамаи навиштаҳо ва масъалаҳо бо ҳамин забон нишон дода мешаванд. Дар вақти имтиҳон забонро иваз кардан мумкин нест.">
      <div class="langbig choice" role="group" aria-label="Забон" data-noi18n>${LANGS.map(([k, , full]) => html`<button class=${'btn' + (getLang() === k ? ' on' : '')} aria-pressed=${getLang() === k ? 'true' : 'false'} onClick=${() => getLang() !== k && setLang(k)}>${full}${getLang() === k ? html`<${Icon} n="check" cls="now" />` : ''}</button>`)}</div><//>
    <${Setting} title="Намуди сайт" note="Интихоби шумо дар ҳамин дастгоҳ нигоҳ дошта мешавад.">
      <div class="choice" role="group" aria-label="Намуди сайт">${[['light', 'sun', 'Равшан'], ['dark', 'moon', 'Торик']].map(([k, ic, t]) => html`<button class=${'btn' + (theme === k ? ' on' : '')} aria-pressed=${theme === k ? 'true' : 'false'} onClick=${() => themeNow() !== k && switchTheme()}><${Icon} n=${ic} />${t}${theme === k ? html`<${Icon} n="check" cls="now" />` : ''}</button>`)}</div><//>
    <${Setting} title="Ном, логин ва парол" note="Барои сабти ҳар тағйирот пароли ҳозира лозим аст.">
      <form class="form" onSubmit=${save} noValidate>
        <label class="f">Ном ва насаб<input class="i" autocomplete="name" value=${f.name} onInput=${e => setF({ ...f, name: e.target.value })} /></label>
        <label class="f">Логини нав<input class="i" autocapitalize="off" autocomplete="username" spellcheck=${false} value=${f.login} onInput=${e => setF({ ...f, login: e.target.value })} /></label>
        <label class="f">Пароли нав<input class="i" type="password" autocomplete="new-password" value=${f.new_password} onInput=${e => setF({ ...f, new_password: e.target.value })} /><span class="hint">Ҳадди ақал 8 аломат; холӣ монад — парол иваз намешавад.</span></label>
        <label class="f">Пароли ҳозира (барои тасдиқ)<input class="i" type="password" autocomplete="current-password" value=${f.current_password} onInput=${e => setF({ ...f, current_password: e.target.value })} aria-invalid=${err ? 'true' : undefined} /></label>
        ${err && html`<div class="err" role="alert"><${Icon} n="alert" s=${16} />${err}</div>`}
        ${msg && html`<div class="notice ok" role="status">${msg}</div>`}
        <div><button class="btn p lg" disabled=${busy}>Захира кун</button></div>
      </form><//>
    ${me.role === 'teacher' && html`<${Setting} title="Telegram" note="Хабарҳои муҳим ба телефони шумо меоянд."><${TelegramCard} /><//><${Setting} title="Устодон"><${TeacherAccounts} /><//>`}
  </div>`;
}

// Ҳисоб бо пароли намоишии оммавӣ («ilmspace»): ҳар кас метавонад ворид шавад — фавран иваз кунед
function WeakPassword({ me, onSaved }) {
  const [a, setA] = useState(''); const [b, setB] = useState('');
  const [err, setErr] = useState(null); const [busy, setBusy] = useState(false);
  const save = async e => {
    e.preventDefault(); setErr(null);
    if (a.length < 8) return setErr('Пароли нав бояд ҳадди ақал 8 аломат бошад.');
    if (a !== b) return setErr('Ду парол якхела нестанд. Боз як бор нависед.');
    setBusy(true);
    try { const r = await api('/api/me', { method: 'PUT', body: { current_password: 'ilmspace', new_password: a } }); onSaved(r.user); toast('Пароли нав гузошта шуд. Онро дар хотир нигоҳ доред.', { tone: 'ok' }); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return html`<div class="weakpw" role="alert"><form class="weakpw-in" onSubmit=${save} noValidate>
    <div class="weakpw-t"><${Icon} n="alert" s=${24} /><span>Пароли шумо <b>ilmspace</b> аст — онро ҳама медонанд!</span></div>
    <div class="weakpw-s">Ин пароли намоишӣ дар интернет навишта шудааст. Ҳар кас метавонад бо ҳисоби <b>${me.login}</b> ворид шавад${me.role === 'teacher' ? ' ва, масалан, блоки имтиҳонро бардорад' : ''}. Ҳозир пароли нав гузоред:</div>
    <div class="weakpw-f">
      <input class="i" type="password" autocomplete="new-password" placeholder="Пароли нав (8+ аломат)" aria-label="Пароли нав" value=${a} onInput=${e => setA(e.target.value)} />
      <input class="i" type="password" autocomplete="new-password" placeholder="Боз як бор" aria-label="Пароли нав боз як бор" value=${b} onInput=${e => setB(e.target.value)} />
      <button class="btn p" disabled=${busy}>Нигоҳ дор</button>
    </div>
    ${err && html`<div class="err"><${Icon} n="alert" s=${16} />${err}</div>`}
  </form></div>`;
}

function App() {
  const [me, setMe] = useState(undefined);
  const [judge, setJudge] = useState(null);
  const [storage, setStorage] = useState(null);
  const hash = useHash();
  const load = () => api('/api/me').then(r => { setMe(r.user); setJudge(r.judge); setStorage(r.storage); }).catch(() => setMe(store.get('me') || null));
  useEffect(() => { load(); }, []);
  useEffect(() => { if (me) { store.set('me', me); connectEvents(); } else disconnectEvents(); }, [me?.id]);
  useEvents(ev => {
    if (me?.role === 'teacher' && ev.type === 'copy' && ev.a) {
      toast(ev.exam ? `ИМТИҲОН: ${ev.a} ва ${ev.b} коди якхела фиристоданд («${ev.problem}»). «Коди якхела»-ро бинед.` : `${ev.a} ва ${ev.b} коди якхела фиристоданд («${ev.problem}»).`, { big: !!ev.exam, tone: ev.exam ? 'bad' : 'warn', icon: 'inspect' });
      return;
    }
    if (me?.role === 'teacher' && ev.type === 'exam' && ev.name) {
      if (ev.blocked) toast(`${ev.name} аз имтиҳон блок шуд (3 вайронкунӣ). Дар «Шогирдон» ё дар рӯзи имтиҳон «Блокро бардор»-ро пахш кунед.`, { big: true, tone: 'bad' });
      else if (ev.count) toast(`${ev.name}: вайронкунӣ ${ev.count} аз 3 — ${VIOL[ev.vtype]?.[0] || ev.vtype}`, { tone: 'warn' });
      else if (ev.finished) toast(`${ev.name} имтиҳонро тамом кард: ${ev.points ?? 0}/${ev.max ?? 0} хол (${ev.percent ?? 0}%).`, { tone: 'ok' });
      return;
    }
    if (me?.role !== 'student') return;
    if (ev.type === 'comment') toast('Устод ба коди шумо шарҳ гузошт. Масъаларо кушоед → «Кӯшишҳо».', { icon: 'comment' });
    if (ev.type === 'help' && ev.action === 'take') toast('Устод дархости шуморо гирифт — ҳозир ёрӣ медиҳад.', { icon: 'hand' });
    if (ev.type === 'help' && ev.action === 'done') toast('Устод дархости ёрии шуморо анҷомёфта қайд кард.', { tone: 'ok' });
    if (ev.type === 'assignment') toast('Вазифаи нави хонагӣ илова шуд.', { icon: 'pin' });
  }, [me?.role]);
  // Навигатсияи поён (телефон): дар саҳифаи ҳалли масъала ҷояшро тугмаҳои «Санҷ / Фирист» мегиранд.
  // Саҳифаҳои корӣ (дарси зинда, муҳаррир) дар экрани калон васеътаранд — сарлавҳа ҳам бо онҳо баробар мешавад
  const top = hash.slice(1).split('?')[0].split('/').filter(Boolean)[0];
  const dock = !!me && top !== 'projector' && !(me.role === 'student' && (top === 'set' || top === 'p'));
  useEffect(() => { const c = document.documentElement.classList; c.toggle('has-dock', dock); c.toggle('no-dock', !dock); c.toggle('wide', ['live', 'set', 'p'].includes(top)); }, [dock, top]);
  if (me === undefined) return html`<${Loading} />`;
  if (!me) return html`<${Auth} onAuth=${u => { setMe(u); location.hash = '#/'; load(); }} />`;
  const logout = async () => { try { await api('/api/logout', { method: 'POST' }); } catch {} store.del('me'); setMe(null); };

  const [path, qs] = hash.slice(1).split('?');
  const q = Object.fromEntries(new URLSearchParams(qs || ''));
  const seg = path.split('/').filter(Boolean);
  if (seg[0] === 'projector' && me.role === 'teacher') return html`<${ProjectorScreen} id=${seg[1]} />`;
  let page;
  const T = me.role === 'teacher';
  if (me.role === 'parent') page = seg[0] === 'profile' ? html`<${Profile} me=${me} onSaved=${u => setMe(u)} />` : html`<${ParentHome} user=${me} />`;
  else if (!seg.length) page = T ? html`<${TeacherHome} me=${me} />` : html`<${StudentHome} user=${me} />`;
  else if (seg[0] === 'groups' && T) page = html`<${GroupsPage} />`;
  else if (seg[0] === 'course') page = html`<${CourseMap} key=${seg[1] || 'mine'} gid=${seg[1] ? Number(seg[1]) : null} />`;
  else if (seg[0] === 'set') page = html`<${SetPage} key=${seg[1]} user=${me} lid=${seg[1]} kind=${seg[2]} idx=${seg[3]} />`;
  else if (seg[0] === 'journal') page = T ? html`<${TeacherJournals} />` : html`<${Journal} />`;
  else if (seg[0] === 'cert') page = T ? html`<${CertificatePage} key=${path} gid=${Number(seg[1])} uid=${seg[2]} me=${me} />` : html`<div class="page"><div class="notice">Ин саҳифа танҳо барои устод аст.</div></div>`;
  else if (seg[0] === 'copies' && T) page = html`<${CopiesPage} openId=${q.id} />`;
  else if (seg[0] === 'profile') page = html`<${Profile} me=${me} onSaved=${u => setMe(u)} />`;
  else if (seg[0] === 'problems') page = html`<${ProblemsList} user=${me} />`;
  else if (seg[0] === 'p' && !T) page = html`<${Workspace} key=${seg[1] + (q.lesson || '')} user=${me} pid=${Number(seg[1])} lessonId=${q.lesson ? Number(q.lesson) : null} />`;
  else if (seg[0] === 'lesson' && !T) page = html`<${StudentLesson} id=${seg[1]} />`;
  else if (seg[0] === 'g' && T && seg[2] === 's') page = html`<${StudentProgress} key=${seg[3]} gid=${seg[1]} uid=${seg[3]} />`;
  else if (seg[0] === 'g' && T) page = html`<${GroupPage} key=${seg[1]} id=${seg[1]} tab=${q.tab} day=${q.day} />`;
  else if (seg[0] === 'live' && T) page = html`<${LiveLesson} key=${seg[1]} id=${seg[1]} />`;
  else if (seg[0] === 'report' && T) page = html`<${Report} key=${seg[1]} id=${seg[1]} />`;
  else if (seg[0] === 'problem' && T) page = html`<${ProblemEditor} key=${seg[1]} id=${seg[1]} />`;
  else if (seg[0] === 'template' && T) page = html`<${TemplateEditor} key=${seg[1]} id=${seg[1]} />`;
  else page = html`<${NotFound} />`;
  return html`<a class="skip" href="#main" onClick=${e => { e.preventDefault(); document.getElementById('main').focus(); }}>Ба мундариҷа гузар</a><${Header} user=${me} hash=${hash} onLogout=${logout} judge=${judge} storage=${storage} />${me.weak_pw ? html`<${WeakPassword} me=${me} onSaved=${u => setMe(u)} />` : ''}<div class="routebar go" key=${path} aria-hidden="true"></div><main id="main" tabindex="-1">${page}</main><${Foot} />${dock ? html`<${Dock} role=${me.role} hash=${hash} />` : ''}`;
}
// Дар клавиатура як тугма намерасад — саҳифа ёфт нашуд
const NotFound = () => html`<div class="page nf"><div class="nf-t"><div class="fig">404</div><h1>Саҳифа ёфт нашуд</h1><a class="btn p lg" href="#/"><${Icon} n="left" />Ба саҳифаи асосӣ</a></div><div class="nf-p"><${Photo} name="404" eager sizes="(max-width: 860px) 100vw, 60vw" /></div></div>`;

startI18n();
startMotion();
// Паёми браузер дар бораи майдони холӣ ё нодуруст — ба забони сайт (вагарна «Please fill out this field»)
addEventListener('invalid', e => {
  const el = e.target; if (!el.setCustomValidity) return;
  el.setCustomValidity('');
  if (!el.validity.valid) el.setCustomValidity(tr(el.validity.valueMissing ? 'Ин майдонро пур кунед.' : 'Қимати дуруст нависед.'));
}, true);
addEventListener('input', e => e.target.setCustomValidity?.(''), true);
render(html`<${App} />`, document.getElementById('app'));
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
