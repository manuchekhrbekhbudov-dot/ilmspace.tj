import { html, render, useState, useEffect, api, connectEvents, disconnectEvents, Loading, store, useEvents, toast } from './lib.js';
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
function toggleTheme() {
  const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next; try { localStorage.setItem('theme3', next); } catch {}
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

// Нишони ILMSPACE: бом, чорчӯба ва «iLM» бо нуқтаи норинҷӣ
// Интихоби забон: ТҶ / RU / EN
// «Насб кун»: сайтро мисли барнома дар телефон ё компютер насб кардан
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; dispatchEvent(new Event('codelab-installable')); });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
function InstallButton() {
  const [, force] = useState(0);
  const [help, setHelp] = useState(false);
  useEffect(() => { const f = () => force(x => x + 1); addEventListener('codelab-installable', f); addEventListener('appinstalled', f); return () => { removeEventListener('codelab-installable', f); removeEventListener('appinstalled', f); }; }, []);
  if (standalone() || (!installEvt && !isIOS)) return null;
  const go = async () => { if (installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch {} installEvt = null; force(x => x + 1); } else setHelp(true); };
  return html`<button class="btn installbtn" onClick=${go} title="Сайтро мисли барнома насб кунед">📲 Насб кун</button>
    ${help && html`<div class="modal-bg" onClick=${() => setHelp(false)}><div class="modal" role="dialog" aria-label="Насб кун"><h2>📲 Насб дар iPhone</h2>
      <ol class="installsteps"><li>Дар поён тугмаи <b>«Мубодила» ⬆</b>-ро пахш кунед.</li><li><b>«Ба экрани асосӣ илова кунед»</b>-ро интихоб кунед.</li><li><b>«Илова»</b>-ро пахш кунед — нишони ILMSPACE дар экран пайдо мешавад.</li></ol>
      <button class="btn p" onClick=${() => setHelp(false)}>Фаҳмидам</button></div></div>`}`;
}
const LangSwitch = () => html`<div class="langsw" role="group" aria-label="Забон / Язык / Language" data-noi18n>${LANGS.map(([k, short, full]) => html`<button class=${'lang' + (getLang() === k ? ' on' : '')} aria-pressed=${getLang() === k ? 'true' : 'false'} title=${full} onClick=${() => getLang() !== k && setLang(k)}>${short}</button>`)}</div>`;
const LogoMark = () => html`<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M14 20 L32 8 L50 20" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="13" y="25" width="38" height="30" rx="6" fill="none" stroke="#fff" stroke-width="3.5"/>
  <path d="M22.5 33 a3 3 0 0 1 0 6 z" fill="#ff7e2c"/><rect x="21" y="40" width="3.5" height="9" fill="#fff"/>
  <path d="M27 33 h3.5 v12.5 h5.5 v3.5 h-9 z" fill="#fff"/><path d="M37.5 33 h3.5 l2.2 5 l2.2 -5 h3.5 v16 h-3.5 v-9 l-2.2 5 l-2.2 -5 v9 h-3.5 z" fill="#fff"/></svg>`;
function Header({ user, hash, onLogout, judge, storage }) {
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
  const FEAT = [['📚', '745 масъала аз осон то душвор'], ['⚡', 'Санҷиши худкор — натиҷа дар чанд сония'], ['📊', 'Журнал, баҳо ва пешрафт дар як ҷо']];
  return html`<div class="auth">
    <aside class="auth-l">
      <div class="auth-brand"><span class="auth-logo"><${LogoMark} /><i></i></span><b>ILMSPACE</b> <span>CodeLab</span></div>
      <div class="auth-hero"><h1>Барномасозиро бо C++ дар як ҷо омӯзед</h1>
        <p>Дарсҳо, масъалаҳо, имтиҳонҳо ва журнал — барои шогирд ва устоди маркази ilmspace.tj.</p>
        <div class="auth-feats">${FEAT.map(([i, t]) => html`<div class="auth-feat"><span>${i}</span>${t}</div>`)}</div></div>
      <div class="auth-foot">© ILMSPACE CodeLab · Омӯзиши барномасозӣ бо забони тоҷикӣ</div>
    </aside>
    <main class="auth-r">
      <div class="auth-top"><div class="auth-brand mob"><span class="auth-logo"><${LogoMark} /><i></i></span><b>ILMSPACE</b> <span>CodeLab</span></div><${LangSwitch} /></div>
      <div class="auth-box">
        <h2>${mode === 'login' ? 'Хуш омадед' : mode === 'teacher' ? 'Сабти номи устод' : 'Сабти ном'}</h2>
        <p class="muted">${mode === 'login' ? 'Барои идома ба ҳисоби худ ворид шавед' : mode === 'teacher' ? 'Пас аз сабти ном устоди асосӣ дархостро тасдиқ мекунад' : 'Ҳисоби нави шогирд созед — 1 дақиқа'}</p>
        <div class="seg auth-seg auth-seg3">
          <button class=${mode === 'login' ? 'on' : ''} onClick=${() => go('login')}>Ворид шав</button>
          <button class=${mode === 'register' ? 'on' : ''} onClick=${() => go('register')}>🧑‍🎓 Шогирд</button>
          <button class=${mode === 'teacher' ? 'on' : ''} onClick=${() => go('teacher')}>👩‍🏫 Устод</button>
        </div>
        ${sent && html`<div class="notice ok-n" role="status"><b>✅ Дархост фиристода шуд, ${sent}!</b><br />Устоди асосӣ онро тасдиқ мекунад. Баъд бо ҳамин логин ва парол «Ворид шав»-ро пахш кунед.</div>`}
        <form class="col" onSubmit=${submit} noValidate>
          ${mode !== 'login' && html`<label class="f">Ном ва насаб<span class="inico"><i aria-hidden="true">👤</i><input class="i" autocomplete="name" value=${f.name} onInput=${e => setF({ ...f, name: e.target.value })} placeholder="Ном ва насаби худ" /></span></label>`}
          <label class="f">Логин<span class="inico"><i aria-hidden="true">@</i><input class="i mono" autocomplete="username" autocapitalize="off" value=${f.login} onInput=${e => setF({ ...f, login: e.target.value })} placeholder=${mode !== 'login' ? 'масалан: манучер' : 'логини шумо'} /></span></label>
          <label class="f">Парол<span class="inico"><i aria-hidden="true">🔒</i><input class="i" type=${showPw ? 'text' : 'password'} autocomplete=${mode === 'login' ? 'current-password' : 'new-password'} value=${f.password} onInput=${e => setF({ ...f, password: e.target.value })} placeholder=${mode !== 'login' ? 'Парол нависед' : ''} /><button type="button" class="eye" onClick=${() => setShowPw(v => !v)} aria-label="Паролро нишон деҳ">${showPw ? '🙈' : '👁'}</button></span></label>
          ${mode !== 'login' && html`<div class="small muted">Парол — на кам аз 8 ҳарф.</div>`}
          ${err && html`<div class="err" role="alert">${err}</div>`}
          <button class="btn p lg auth-go" disabled=${busy}>${busy ? html`<span class="spin"></span>` : ''} ${mode === 'login' ? 'Ворид шудан' : mode === 'teacher' ? 'Дархост фирист' : 'Сабти ном кун'}</button>
          ${mode === 'login' ? html`<div class="auth-alt">Ҳисоб надоред? <a href="#" onClick=${e => { e.preventDefault(); go('register'); }}>Сабти ном</a></div>`
            : mode === 'teacher' ? '' : html`<div class="small muted" style="text-align:center">Пас аз сабти ном логини худро ба устод гӯед ё рамзи даъвати гурӯҳро ворид кунед.</div>`}
        </form>
      </div>
    </main>
  </div>`;
}

function Profile({ me, onSaved }) {
  const [f, setF] = useState({ name: me.name, login: me.login, new_password: '', current_password: '' });
  const [msg, setMsg] = useState(null); const [err, setErr] = useState(null); const [busy, setBusy] = useState(false);
  const demo = me.login === 'ustod' || me.login === 'shogird' || me.login === 'begona';
  const save = async e => {
    e.preventDefault(); setErr(null); setMsg(null);
    if (!f.current_password) return setErr('Пароли ҳозираро нависед.');
    setBusy(true);
    try { const r = await api('/api/me', { method: 'PUT', body: f }); onSaved(r.user); setF({ ...f, new_password: '', current_password: '' }); setMsg(`Захира шуд. Акнун бо логини «${r.user.login}» ворид мешавед.`); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return html`<div class="page" style="max-width:560px">
    <h1 style="margin-bottom:12px">Ҳисоби ман</h1>
    <div class="card langcard"><h3>🌐 Забони сайт</h3><p class="muted small">Ҳамаи навиштаҳо ва масъалаҳо бо ҳамин забон нишон дода мешаванд. Дар вақти имтиҳон забонро иваз кардан мумкин нест.</p>
      <div class="langbig" role="group" aria-label="Забон" data-noi18n>${LANGS.map(([k, short, full]) => html`<button class=${'btn' + (getLang() === k ? ' p' : '')} aria-pressed=${getLang() === k ? 'true' : 'false'} onClick=${() => getLang() !== k && setLang(k)}>${full}</button>`)}</div></div>
    ${demo && html`<div class="notice warn" style="margin-bottom:14px">Ин ҳисоби намоишӣ аст ва пароли онро ҳама медонанд. Логин ва паролро ба худатон иваз кунед — гурӯҳҳо ва дарсҳо ҳамроҳи ҳисоб мемонанд.</div>`}
    <form class="col card" onSubmit=${save} noValidate>
      <label class="f">Ном ва насаб<input class="i" value=${f.name} onInput=${e => setF({ ...f, name: e.target.value })} /></label>
      <label class="f">Логини нав<input class="i mono" autocapitalize="off" value=${f.login} onInput=${e => setF({ ...f, login: e.target.value })} /></label>
      <label class="f">Пароли нав (ҳадди ақал 8 аломат; холӣ монад — парол иваз намешавад)<input class="i" type="password" autocomplete="new-password" value=${f.new_password} onInput=${e => setF({ ...f, new_password: e.target.value })} /></label>
      <div class="sep"></div>
      <label class="f">Пароли ҳозира (барои тасдиқ)<input class="i" type="password" autocomplete="current-password" value=${f.current_password} onInput=${e => setF({ ...f, current_password: e.target.value })} /></label>
      ${err && html`<div class="err" role="alert">${err}</div>`}
      ${msg && html`<div class="notice ok" role="status">${msg}</div>`}
      <div><button class="btn p lg" disabled=${busy}>Захира кун</button></div>
    </form>
    ${me.role === 'teacher' && html`<div style="margin-top:16px"><${TelegramCard} /></div><div style="margin-top:16px"><${TeacherAccounts} /></div>`}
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
      toast(ev.exam ? `🚨 ИМТИҲОН: ${ev.a} ва ${ev.b} коди якхела фиристоданд («${ev.problem}»). «Коди якхела»-ро бинед.` : `🕵️ ${ev.a} ва ${ev.b} коди якхела фиристоданд («${ev.problem}»).`, { big: !!ev.exam });
      return;
    }
    if (me?.role === 'teacher' && ev.type === 'exam' && ev.name) {
      if (ev.blocked) toast(`⛔ ${ev.name} аз имтиҳон блок шуд (3 вайронкунӣ). Дар «Шогирдон» ё дар рӯзи имтиҳон «Блокро бардор»-ро пахш кунед.`, { big: true });
      else if (ev.count) toast(`⚠ ${ev.name}: вайронкунӣ ${ev.count} аз 3 — ${VIOL[ev.vtype]?.[0] || ev.vtype}`);
      else if (ev.finished) toast(`✓ ${ev.name} имтиҳонро тамом кард: ${ev.points ?? 0}/${ev.max ?? 0} хол (${ev.percent ?? 0}%).`, { big: false });
      return;
    }
    if (me?.role !== 'student') return;
    if (ev.type === 'comment') toast('💬 Устод ба коди шумо шарҳ гузошт. Масъаларо кушоед → «Кӯшишҳо».');
    if (ev.type === 'help' && ev.action === 'take') toast('✋ Устод дархости шуморо гирифт — ҳозир ёрӣ медиҳад.');
    if (ev.type === 'help' && ev.action === 'done') toast('✓ Устод дархости ёрии шуморо анҷомёфта қайд кард.');
    if (ev.type === 'assignment') toast('📌 Вазифаи нави хонагӣ илова шуд.');
  }, [me?.role]);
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
  else if (seg[0] === 'cert') page = T ? html`<${CertificatePage} key=${path} gid=${Number(seg[1])} uid=${seg[2]} me=${me} />` : html`<div class="page"><div class="card">Ин саҳифа танҳо барои устод аст.</div></div>`;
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
  else page = html`<div class="page"><div class="empty"><h3>Саҳифа ёфт нашуд</h3><a href="#/">Ба саҳифаи асосӣ</a></div></div>`;
  return html`<${Header} user=${me} hash=${hash} onLogout=${logout} judge=${judge} storage=${storage} />${me.weak_pw ? html`<${WeakPassword} me=${me} onSaved=${u => setMe(u)} />` : ''}${page}`;
}

startI18n();
// Паёми браузер дар бораи майдони холӣ ё нодуруст — ба забони сайт (вагарна «Please fill out this field»)
addEventListener('invalid', e => {
  const el = e.target; if (!el.setCustomValidity) return;
  el.setCustomValidity('');
  if (!el.validity.valid) el.setCustomValidity(tr(el.validity.valueMissing ? 'Ин майдонро пур кунед.' : 'Қимати дуруст нависед.'));
}, true);
addEventListener('input', e => e.target.setCustomValidity?.(''), true);
render(html`<${App} />`, document.getElementById('app'));
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
