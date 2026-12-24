import { html, render, useState, useEffect, api, connectEvents, disconnectEvents, Loading, store, useEvents, toast } from './lib.js';
import { Workspace } from './workspace.js';
import { StudentHome, ProblemsList, StudentLesson } from './student.js';
import { TeacherHome, GroupsPage, GroupPage, Report, StudentProgress } from './teacher.js';
import { LiveLesson, ProjectorScreen } from './live.js';
import { ProblemEditor, TemplateEditor } from './authoring.js';
import { CourseMap, SetPage } from './course.js';
import { VIOL } from './setview.js';
import { Journal, TeacherJournals } from './journal.js';
import { Header, WeakPassword, LogoMark } from './shell.js';
import { LANGS, getLang, setLang, startI18n, tr } from './i18n.js';
import { CertificatePage, CopiesPage, TelegramCard } from './extras.js';
import { ParentHome, TeacherAccounts } from './parent.js';

function useHash() {
  const [h, setH] = useState(location.hash || '#/');
  useEffect(() => { const f = e => { try { const old = new URL(e.oldURL).hash || '#/'; if (old.split('?')[0] !== (location.hash || '#/').split('?')[0]) window.__prevHash = old; } catch {} setH(location.hash || '#/'); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return h;
}

// Интихоби забон: ТҶ / RU / EN
const LangSwitch = () => html`<div class="langsw" role="group" aria-label="Забон / Язык / Language" data-noi18n>${LANGS.map(([k, short, full]) => html`<button class=${'lang' + (getLang() === k ? ' on' : '')} aria-pressed=${getLang() === k ? 'true' : 'false'} title=${full} onClick=${() => getLang() !== k && setLang(k)}>${short}</button>`)}</div>`;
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
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js?classic').catch(() => {}));
