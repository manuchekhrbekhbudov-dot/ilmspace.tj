// Саҳифаҳои устод: асосӣ, гурӯҳҳо, шогирдон, вазифаҳо, ҳисобот
import { html, useState, useEffect, api, useLoad, useEvents, Loading, ErrorBox, Empty, Modal, ask, fTime, fDate, fDateTime, fWeekday, dushanbeToday, dushanbeDateOf, TOPIC, TOPIC_KEYS, Verdict, toast, copyText, CodeView, since } from './lib.js';
import { Icon, Stage, Sec, Meter, Num, Links, Menu, PwCard, Photo, weekPhoto, intoView, nb, shy } from './ui.js';
import { STATE } from './student.js';
import { CourseMap, ExamReasons } from './course.js';
import { Journal } from './journal.js';
import { FeedbackSummary, CopyPanel } from './extras.js';
import { ParentAccount, TeacherRequests } from './parent.js';

const OK = { tone: 'ok' }, BAD = { tone: 'bad' };
/** Рамзи ҳафта барои дарси №N (ҳафтае 6 дарс) */
const photoOf = l => weekPhoto(Math.ceil((l?.number || 1) / 6));

// ───── Диққат: шогирдони блокшуда ─────
function BlockedPanel() {
  const [{ data }, reload] = useLoad(() => api('/api/teacher/alerts'));
  useEvents(ev => { if (ev.type === 'exam') reload(true); });
  if (!data?.blocked?.length) return null;
  const unblock = async b => { try { await api(`/api/lessons/${b.lesson_id}/unblock`, { method: 'POST', body: { user_id: b.user_id } }); toast(`Блоки ${b.name} бардошта шуд — ӯ боз ба имтиҳон медарояд.`, OK); reload(true); } catch (e) { toast(e.message, BAD); } };
  return html`<section class="att bad blockpanel" role="alert" aria-label="Шогирдони блокшуда">
    <div class="att-h"><h2><${Icon} n="ban" />${`Шогирдони блокшуда: ${data.blocked.length}`}</h2><p>Ин шогирдон дар имтиҳон 3 вайронкунӣ карданд. Танҳо шумо блокро бардошта метавонед.</p></div>
    <div class="rows">${data.blocked.map(b => html`<div class="rw two" key=${b.user_id + '-' + b.lesson_id}>
      <span class="grow"><span class="t1">${b.name}</span><span class="t2">${b.group_name} · ${b.lesson_title} · ${since(b.updated_at) === '0 дақ.' ? 'ҳозир' : since(b.updated_at) + ' пеш'}</span></span>
      <a class="btn sm ghost" href=${'#/g/' + b.group_id + '?tab=students'}>Гурӯҳ</a>
      <button class="btn sm p" onClick=${() => unblock(b)}>Блокро бардор</button></div>`)}</div>
  </section>`;
}
/** Шогирдони нав, ки тасдиқро интизоранд (дар ҳамаи гурӯҳҳо) */
const PendingRows = ({ groups }) => { const l = groups.filter(g => g.pendingCount > 0); return l.length ? html`<section class="att">
  <div class="att-h"><h2><${Icon} n="userplus" />Дархостҳои нав</h2></div>
  <div class="rows">${l.map(g => html`<a class="rw" href=${`#/g/${g.id}?tab=students`}><span class="grow"><span class="t1">${g.name}</span><span class="t2">${`${g.pendingCount} шогирди нав`}</span></span><${Icon} n="right" cls="go" /></a>`)}</div></section>` : null; };

// ───── «Кӣ қафо мондааст» ─────
function RiskPanel() {
  const [{ data }] = useLoad(() => api('/api/teacher/risk'));
  const [all, setAll] = useState(false);
  if (!data?.students?.length) return null;
  const list = all ? data.students : data.students.slice(0, 5);
  return html`<${Sec} title="Кӣ қафо мондааст" aside=${`${data.students.length} шогирд`} cls="risk">
    <p class="muted small">2+ рӯз кор накард, вазифа, миёна аз 50% кам, ғоибӣ</p>
    <div class="rows">${list.map(st => html`<a class="rw" href=${`#/g/${st.group_id}/s/${st.user_id}`}>
      <span class="rk-w"><span class="t1">${st.name}</span><span class="t2">${st.group_name}</span></span>
      <span class="rk-r">${st.reasons.map(r => html`<span class=${r.level >= 2 ? 'hot' : ''}>${r.text}</span>`)}</span><${Icon} n="right" cls="go" /></a>`)}</div>
    ${data.students.length > 5 && html`<button class="btn sm" onClick=${() => setAll(!all)}>${all ? 'Камтар нишон деҳ' : `Ҳамаро нишон деҳ (${data.students.length})`}</button>`}
  <//>`;
}

// ───── Асосӣ ─────
const T_LINKS = [['#/journal', 'journal', 'Журнал'], ['#/problems', 'problems', 'Масъалаҳо'], ['#/copies', 'inspect', 'Коди якхела'], ['#/profile', 'settings', 'Танзимот']];
const HELP_STEPS = [
  ['play', 'Дарсро оғоз кун', 'Дар саҳифаи асосӣ «Дарсро оғоз кун»-ро пахш кунед. Рӯз кушода мешавад ва шумо мебинед, ки кӣ ҳал кард ва кӣ хато кард.'],
  ['journal', 'Ҳозирӣ ва хол', 'Дар журнал ҳозириро қайд кунед ва хол аз 0 то 5 гузоред. Худкор захира мешавад.'],
  ['chart', 'Ҳисобот', 'Баъди дарс: кадом масъала мушкил буд ва кӣ ёрӣ мехоҳад.'],
  ['timer', 'Рӯзи имтиҳон', 'Вақти оғоз ва анҷомро гузоред — имтиҳон худаш кушода ва баста мешавад.'],
  ['userplus', 'Шогирди нав', 'Гурӯҳ → «Шогирд илова кун» → логини шогирдро нависед.'],
];
function HelpModal({ onClose }) {
  return html`<${Modal} title="Чӣ кор кунам? — роҳнамои кӯтоҳ" onClose=${onClose}>
    <ol class="helplist">${HELP_STEPS.map(([ic, t, d]) => html`<li><${Icon} n=${ic} /><div><b>${t}</b><p>${d}</p></div></li>`)}</ol>
    <button class="btn p" onClick=${onClose}>Фаҳмидам</button>
  <//>`;
}
/** Амали асосии дарси имрӯза: оғоз → дарси зинда; имтиҳон → рӯзи он */
function LessonAction({ g, lg }) {
  const t = g.today_lesson, [busy, setBusy] = useState(false);
  const cls = 'btn' + (lg ? ' p lg' : ' sm');
  const start = async () => { setBusy(true); try { await api(`/api/lessons/${t.id}/start`, { method: 'POST' }); location.hash = '#/live/' + t.id; } catch (e) { toast(e.message, BAD); } finally { setBusy(false); } };
  if (t.kind === 'exam') return html`<a class=${cls} href=${`#/g/${g.id}?tab=course&day=${t.id}`}>Ба имтиҳон<${Icon} n="right" cls="go" /></a>`;
  if (t.status === 'live') return html`<a class=${cls} href=${'#/live/' + t.id}>Ба дарси зинда<${Icon} n="right" cls="go" /></a>`;
  return html`<button class=${cls} disabled=${busy} onClick=${start}><${Icon} n="play" />Дарсро оғоз кун</button>`;
}
/** Рақамҳои имрӯз: ҳозирӣ, хол, ҳисобот */
function TodayFigures({ g }) {
  const t = g.today_lesson, n = g.students, sub = t.submissions || 0;
  const cell = (href, title, note, fig, go) => html`<li class="tstep"><a href=${href}><span class="ts-t"><b>${title}</b><small>${note}</small></span><span class="ts-f">${fig}</span><span class="ts-go">${go}<${Icon} n="right" cls="go" /></span></a></li>`;
  const of = v => html`<span class="fig"><${Num} v=${v} /><small>/${n}</small></span><${Meter} done=${v} total=${n} />`;
  return html`<ol class="tsteps plain">
    ${cell(`#/g/${g.id}?tab=journal`, 'Ҳозирӣ', 'Кӣ ба дарс омад', of(t.attendance), 'Журнал')}
    ${cell(`#/g/${g.id}?tab=journal`, 'Хол', 'Баҳои дарс, аз 0 то 5', of(t.scored), 'Журнал')}
    ${cell(`#/report/${t.id}`, 'Кӯшишҳо', 'Чанд бор код фиристоданд', html`<span class="fig"><${Num} v=${sub} /></span>`, 'Ҳисобот')}</ol>`;
}
export function TeacherHome({ me }) {
  const [{ data, loading, error }, reload] = useLoad(() => api('/api/groups'));
  const [help, setHelp] = useState(false);
  useEvents(ev => { if (['members', 'help', 'lesson', 'journal'].includes(ev.type)) reload(true); });
  if (loading) return html`<${Loading} />`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const today = data.filter(g => g.today_lesson).sort((a, b) => (b.today_lesson.status === 'live') - (a.today_lesson.status === 'live') || a.today_lesson.scheduled_at.localeCompare(b.today_lesson.scheduled_at));
  const next = data.map(g => g.next && { g, n: g.next }).filter(Boolean).sort((a, b) => a.n.scheduled_at.localeCompare(b.n.scheduled_at))[0];
  const first = (me?.name || '').trim().split(/\s+/)[0] || 'устод';
  const [g, ...others] = today, t = g?.today_lesson, live = t?.status === 'live', now = new Date().toISOString();
  return html`<${Stage} photo=${photoOf(t || next?.n)} kicker=${html`<span class="cap1">${fWeekday(now)}, ${fDate(now)}</span><span>${`Салом, ${first}!`}</span>`} title=${t ? t.title : 'Имрӯз дарс нест'}>
    <div class="st-when">${!t ? (next ? html`<${Icon} n="clock" /><span>Дарси навбатӣ</span><span>${fWeekday(next.n.scheduled_at)}, ${fDate(next.n.scheduled_at)}, ${fTime(next.n.scheduled_at)}</span><span>${next.g.name}</span>` : !data.length ? 'Аввал гурӯҳ созед.' : 'Курс тамом шуд.')
      : live ? html`<span class="live-dot"></span><span class="acc">Дарс ҳозир меравад</span><span>${fTime(t.scheduled_at)}</span><span>${g.name}</span>`
      : html`<${Icon} n=${t.kind === 'exam' ? 'shield' : 'clock'} /><span>${t.kind === 'exam' ? 'Имтиҳон' : 'Дарси имрӯз'}</span><span>${t.exam_start ? `${fTime(t.exam_start)} – ${fTime(t.exam_end)}` : fTime(t.scheduled_at)}</span><span>${g.name}</span>`}</div>
    ${t && html`<p class="lead">${live ? 'Кӣ ҳал кард, кӣ ёрӣ мехоҳад' : t.kind === 'exam' ? (t.exam_start ? 'Ягон тугма пахш кардан лозим нест. Пеш аз оғоз шогирдон таймерро мебинанд.' : 'Вақтро гузоред ва назорат кунед') : 'Рӯз барои шогирдон кушода мешавад'}</p>`}
    ${g?.helpOpen > 0 && html`<a class="lnk st-help" href=${'#/live/' + t.id}><${Icon} n="hand" /><span>${`${g.helpOpen} шогирд ёрӣ мехоҳад`}</span></a>`}
    <div class="st-act">
      ${t ? html`<${LessonAction} g=${g} lg />` : next ? html`<a class="btn p lg" href=${'#/g/' + next.g.id}>Ба гурӯҳ<${Icon} n="right" cls="go" /></a>` : html`<a class="btn p lg" href="#/groups">${data.length ? 'Гурӯҳҳо' : 'Гурӯҳ соз'}<${Icon} n="right" cls="go" /></a>`}
      <button class="lnk" onClick=${() => setHelp(true)}><${Icon} n="help" /><span>Чӣ кор кунам?</span></button>
    </div>
  <//>
  <div class="page thome">
    ${t && html`<${TodayFigures} g=${g} />`}
    <div class="atts"><${BlockedPanel} /><${TeacherRequests} banner /><${PendingRows} groups=${data} /><${CopyPanel} /></div>
    ${others.length > 0 && html`<${Sec} title="Дарсҳои дигари имрӯз"><div class="rows">${others.map(o => html`<div class="rw one" key=${o.id}><b class="tnum rw-time">${fTime(o.today_lesson.scheduled_at)}</b><span class="grow"><span class="t1">${o.today_lesson.title}</span><span class="t2">${o.name}</span></span><${LessonAction} g=${o} /></div>`)}</div><//>`}
    ${data.length > 0 && html`<${Sec} title="Гурӯҳҳо" aside=${html`<a href="#/groups">Ҳамаи гурӯҳҳо</a>`}><div class="rows">${data.slice(0, 6).map(x => html`<a class="rw" href=${'#/g/' + x.id}><span class="grow"><span class="t1">${x.name}</span><span class="t2">${`${x.students} шогирд`}</span></span><${Meter} done=${x.lessonsDone} total=${x.lessonsTotal} label="Дарсҳои гузашта" /><span class="tnum">${`${x.lessonsDone}/${x.lessonsTotal} дарс`}</span><${Icon} n="right" cls="go" /></a>`)}</div><//>`}
    <${Links} items=${T_LINKS} />
    ${help && html`<${HelpModal} onClose=${() => setHelp(false)} />`}
  </div>`;
}

// ───── Гурӯҳҳо ─────
export function GroupsPage() {
  const [{ data, loading, error }, reload] = useLoad(() => Promise.all([api('/api/groups'), api('/api/templates')]));
  const [creating, setCreating] = useState(false);
  useEvents(ev => { if (['members', 'lesson'].includes(ev.type)) reload(true); });
  if (loading) return html`<${Loading} />`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const [groups, templates] = data;
  return html`<div class="page">
    <header class="ph"><div><h1>Гурӯҳҳо</h1></div><div class="acts"><button class="btn p" onClick=${() => setCreating(true)}><${Icon} n="plus" />Гурӯҳи нав</button></div></header>
    ${!groups.length && html`<${Empty} title="Ҳанӯз гурӯҳ нест" icon="groups">Гурӯҳи аввалро созед — 24 дарс (ҳафтае 6 бор) худкор ба нақша гирифта мешаванд.<div><button class="btn p" onClick=${() => setCreating(true)}>Гурӯҳ соз</button></div><//>`}
    <div class="glist">${groups.map(g => { const n = g.today_lesson || g.live || g.next; return html`<a class="grow-c" href=${'#/g/' + g.id} key=${g.id}>
      <span class="shot gr-p" aria-hidden="true"><${Photo} name=${photoOf(n)} phone=${photoOf(n) + 'P'} at=${760} sizes="340px" small="96px" /></span>
      <span class="gr-t"><b>${nb(g.name)}</b>
        <span class="gr-next">${g.today_lesson ? html`<span class="acc">${g.live ? 'Дарс меравад' : 'Имрӯз'}</span><span>${fTime(g.today_lesson.scheduled_at)}</span><span>${g.today_lesson.title}</span>` : n ? html`<span>${`Навбатӣ: ${fWeekday(n.scheduled_at)}, ${fDate(n.scheduled_at)}`}</span><span>${n.title}</span>` : 'Курс тамом шуд'}</span>
        ${(g.pendingCount > 0 || g.blocked > 0) && html`<span class="gr-st">${g.pendingCount > 0 && html`<span class="v v-info"><${Icon} n="userplus" s=${16} />${`${g.pendingCount} шогирди нав`}</span>`}${g.blocked > 0 && html`<span class="v v-bad"><${Icon} n="ban" s=${16} />${`${g.blocked} блок`}</span>`}</span>`}</span>
      <span class="gr-f"><span class="fig">${g.students}</span><small>шогирд</small></span>
      <span class="gr-f"><span class="fig">${g.lessonsDone}<small>/${g.lessonsTotal}</small></span><small>дарс</small></span>
      <${Icon} n="right" s=${24} cls="go" /></a>`; })}</div>
    <${RiskPanel} />
    <details class="tmpl-details sec"><summary><span><b>Дарсҳои омода</b> <span class="muted">${`${templates.length} · барои дарси махсус`}</span></span></summary>
      <div class="rows">${templates.map(t => html`<${TemplateRow} t=${t} groups=${groups} key=${t.id} />`)}</div></details>
    ${creating && html`<${GroupForm} onClose=${() => setCreating(false)} onDone=${id => { setCreating(false); location.hash = '#/g/' + id; }} />`}
  </div>`;
}
function TemplateRow({ t, groups }) {
  const [gid, setGid] = useState(groups[0]?.id || '');
  const [busy, setBusy] = useState(false);
  const give = async () => {
    setBusy(true);
    try { const r = await api(`/api/templates/${t.id}/assign`, { method: 'POST', body: { group_id: Number(gid) } }); toast('Дарс ба гурӯҳ дода шуд.', OK); location.hash = '#/live/' + r.lesson_id; }
    catch (e) { toast(e.message, BAD); } finally { setBusy(false); }
  };
  return html`<div class="rw tpl">
    <div class="grow"><h3>${t.title}</h3><span class="t2">${`${TOPIC[t.topic] || t.topic} · ${t.steps.length} қадам`}</span><ol>${t.steps.map(s => html`<li>${s.title}</li>`)}</ol></div>
    <div class="tpl-a">${groups.length > 0 && html`<select class="i" value=${gid} onChange=${e => setGid(e.target.value)} aria-label="Гурӯҳ">${groups.map(g => html`<option value=${g.id}>${g.name}</option>`)}</select>
      <button class="btn p" disabled=${busy || !gid} onClick=${give} title="Ба дарси навбатии ин гурӯҳ гузошта мешавад">Ба гурӯҳ деҳ</button>`}
      <a class="lnk" href=${'#/template/' + t.id}><span>Таҳрир кун ё нусха бардор</span><${Icon} n="right" s=${16} /></a></div>
  </div>`;
}
const WD = [['Дш', 'душанбе'], ['Сш', 'сешанбе'], ['Чш', 'чоршанбе'], ['Пш', 'панҷшанбе'], ['Ҷм', 'ҷумъа'], ['Шб', 'шанбе'], ['Яш', 'якшанбе']];
function GroupForm({ onClose, onDone }) {
  const [f, setF] = useState({ name: '', start_date: dushanbeToday(), lesson_time: '14:00', weekdays: [1, 2, 3, 4, 5, 6], count: 24 });
  const [err, setErr] = useState(null); const [busy, setBusy] = useState(false);
  const submit = async e => { e.preventDefault(); setErr(null); setBusy(true); try { const r = await api('/api/groups', { method: 'POST', body: { ...f, weekdays: f.weekdays.join(',') } }); onDone(r.id); } catch (x) { setErr(x.message); } finally { setBusy(false); } };
  return html`<${Modal} title="Гурӯҳи нав" onClose=${onClose}>
    <form class="form" onSubmit=${submit}>
      <label class="f">Номи гурӯҳ<input class="i" data-focus value=${f.name} onInput=${e => setF({ ...f, name: e.target.value })} placeholder="C++ асосӣ — гурӯҳи 3" required /></label>
      <div class="form3"><label class="f">Санаи оғоз<input class="i" type="date" value=${f.start_date} onInput=${e => setF({ ...f, start_date: e.target.value })} /></label>
        <label class="f">Вақти дарс (Душанбе)<input class="i" type="time" value=${f.lesson_time} onInput=${e => setF({ ...f, lesson_time: e.target.value })} /></label>
        <label class="f">Шумораи дарс<input class="i" type="number" min="1" max="60" value=${f.count} onInput=${e => setF({ ...f, count: Number(e.target.value) })} /></label></div>
      <div class="f"><span>Рӯзҳои дарс</span><div class="wdays">${WD.map(([w, full], i) => { const d = i + 1, on = f.weekdays.includes(d); return html`<button type="button" class="fbtn" aria-pressed=${on ? 'true' : 'false'} title=${full} onClick=${() => setF({ ...f, weekdays: on ? f.weekdays.filter(x => x !== d) : [...f.weekdays, d].sort() })}>${w}</button>`; })}</div></div>
      <p class="hint">Пешфарз: 1 моҳ, ҳафтае 6 дарс (душанбе–шанбе) = 24 дарс. Дарсҳо аз рӯи 6 мавзӯъ ба нақша гирифта мешаванд; ҳар дарсро баъдтар иваз кардан мумкин аст.</p>
      ${err && html`<div class="err" role="alert"><${Icon} n="alert" s=${16} />${err}</div>`}
      <div class="ask-b"><button type="button" class="btn" onClick=${onClose}>Бекор кун</button><button class="btn p" disabled=${busy}>Соз</button></div>
    </form>
  <//>`;
}

// ───── Як гурӯҳ ─────
/** Амалҳо бо аъзо: илова бо логин, қабул, хориҷ */
const memberApi = gid => ({
  add: login => api(`/api/groups/${gid}/members`, { method: 'POST', body: { login } }),
  accept: id => api(`/api/groups/${gid}/members`, { method: 'POST', body: { user_id: id } }),
  remove: id => api(`/api/groups/${gid}/members/${id}`, { method: 'DELETE' }),
});
const InviteCode = ({ code, children }) => html`<div class="invite"><b class="mono">${code}</b><button class="tool" onClick=${() => copyText(code, 'Нусха бардошта шуд.')} aria-label="Рамзро нусха бардор" title="Нусха бардор"><${Icon} n="copy" /></button>${children}</div>`;
function AddByLogin({ gid, reload, msg }) {
  const [login, setLogin] = useState(''); const [err, setErr] = useState(null);
  const add = async e => { e.preventDefault(); setErr(null); try { await memberApi(gid).add(login); setLogin(''); toast(msg, OK); reload(true); } catch (x) { setErr(x.message); } };
  return html`<form class="inl" onSubmit=${add}><input class="i mono" placeholder="логини шогирд" value=${login} onInput=${e => setLogin(e.target.value)} aria-label="Логини шогирд" autocapitalize="off" autocomplete="off" spellcheck=${false} /><button class="btn p" disabled=${!login.trim()}>Илова кун</button>
    ${err && html`<div class="err" role="alert"><${Icon} n="alert" s=${16} />${err}</div>`}</form>`;
}
function QuickStudents({ g, reload, openTab }) {
  const active = g.members.filter(m => m.status === 'active').length;
  return html`<div class="adds">
    <section><h3>Бо логин</h3>
      <p class="muted small">Шогирд дар сайт «Сабти ном» мекунад ва логинашро ба шумо мегӯяд. Логинро ин ҷо нависед — тамом: ҳамаи масъалаҳои курс худкор дар саҳифаи ӯ пайдо мешаванд.</p>
      <${AddByLogin} gid=${g.group.id} reload=${reload} msg="Шогирд илова шуд. Масъалаҳо ҳозир дар саҳифаи ӯ пайдо мешаванд." /></section>
    <section><h3>Ё рамзи даъват</h3><p class="muted small">Шогирд пас аз сабти ном ин рамзро ворид мекунад.</p><${InviteCode} code=${g.group.invite_code} /></section>
    <button class="lnk" onClick=${openTab}><span>${`Дар гурӯҳ ${active} шогирд — рӯйхатро кушо`}</span><${Icon} n="right" s=${16} /></button>
  </div>`;
}
const GTABS = [['course', 'Курс'], ['journal', 'Журнал'], ['students', 'Шогирдон'], ['homework', 'Вазифаи хонагӣ'], ['lessons', 'Ҷадвали дарсҳо']];
export function GroupPage({ id, tab: tab0, day }) {
  const [{ data, loading, error }, reload] = useLoad(() => Promise.all([api(`/api/groups/${id}`), api('/api/templates'), api('/api/problems')]), [id]);
  const [tab, setTab] = useState(tab0 || 'course');
  const [adding, setAdding] = useState(false);
  useEffect(() => { if (tab0) setTab(tab0); }, [tab0]);
  useEvents(ev => { if (['members', 'assignment', 'activity', 'exam', 'lesson', 'journal'].includes(ev.type) && (!ev.group_id || Number(ev.group_id) === Number(id))) reload(true); }, [id]);
  if (loading) return html`<${Loading} />`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const [g, templates, problems] = data;
  const pending = g.members.filter(m => m.status === 'pending'), active = g.members.filter(m => m.status === 'active');
  const count = { students: active.length, homework: g.assignments.length };
  const accept = async m => { try { await memberApi(g.group.id).accept(m.id); toast('Қабул шуд.', OK); reload(true); } catch (x) { toast(x.message, BAD); } };
  return html`<div class="page group">
    <a class="lnk back" href="#/groups"><${Icon} n="left" /><span>Гурӯҳҳо</span></a>
    <header class="ph"><div><h1>${nb(g.group.name)}</h1><div class="kicker"><span>${`${active.length} шогирд`}</span><span>${`ҳар рӯз соати ${g.group.lesson_time}`}</span><span>рамз: <b class="mono">${g.group.invite_code}</b></span></div></div>
      <div class="acts"><button class="btn p" onClick=${() => setAdding(true)}><${Icon} n="userplus" />Шогирд илова кун</button></div></header>
    ${pending.length > 0 && tab !== 'students' && html`<section class="att"><div class="att-h"><h2><${Icon} n="userplus" />${`${pending.length} шогирди нав мехоҳад ба гурӯҳ ҳамроҳ шавад`}</h2></div>
      <div class="rows">${pending.map(m => html`<div class="rw one" key=${m.id}><span class="grow"><span class="t1">${m.name}</span><span class="t2 mono">${m.login}</span></span><button class="btn sm p" onClick=${() => accept(m)}>Қабул кун</button></div>`)}</div></section>`}
    <nav class="seg gtabs" role="tablist" aria-label="Бахшҳои гурӯҳ">${GTABS.map(([k, t]) => html`<button role="tab" ref=${tab === k ? intoView : null} aria-selected=${tab === k ? 'true' : 'false'} class=${tab === k ? 'on' : ''} onClick=${() => setTab(k)}>${t}${count[k] ? html`<small>${count[k]}</small>` : ''}</button>`)}</nav>
    <div class="gbody" key=${tab}>
      ${tab === 'course' && html`<${CourseMap} gid=${Number(id)} embedded openDay=${day ? Number(day) : null} />`}
      ${tab === 'lessons' && html`<${LessonsTab} g=${g} templates=${templates} reload=${reload} />`}
      ${tab === 'students' && html`<${StudentsTab} g=${g} reload=${reload} />`}
      ${tab === 'homework' && html`<${HomeworkTab} g=${g} problems=${problems} reload=${reload} />`}
      ${tab === 'journal' && html`<${Journal} gid=${Number(id)} />`}
    </div>
    ${adding && html`<${Modal} title="Шогирд илова кардан" onClose=${() => setAdding(false)}><${QuickStudents} g=${g} reload=${reload} openTab=${() => { setAdding(false); setTab('students'); }} /><//>`}
  </div>`;
}

const LSTATE = { live: ['Меравад', 'v-info', 'live'], finished: ['Гузашт', 'v-ok', 'check'], planned: ['Ба нақша', 'v-none', 'circle'] };
function LessonsTab({ g, templates, reload }) {
  const [pick, setPick] = useState(null);
  const today = dushanbeToday();
  const apply = async (lid, tid) => { try { await api(`/api/templates/${tid}/assign`, { method: 'POST', body: { lesson_id: lid } }); toast('Дарси омода гузошта шуд.', OK); setPick(null); reload(true); } catch (e) { toast(e.message, BAD); } };
  return html`<div class="rows lsns">${g.lessons.map(l => { const now = dushanbeDateOf(l.scheduled_at) === today, S = LSTATE[l.status] || LSTATE.planned; return html`<div class=${'rw lsn' + (now ? ' now' : '')} key=${l.id}>
      <span class="ls-n tnum">${l.number}</span>
      <a class="grow" href=${'#/live/' + l.id}><span class="t1">${l.title}</span><span class="t2">${now ? html`<span class="acc">Имрӯз</span> · ` : ''}${fWeekday(l.scheduled_at)}, ${fDate(l.scheduled_at)}, ${fTime(l.scheduled_at)}<span class="nw"> · <span>${`${l.steps} масъала`}</span></span></span></a>
      <span class=${'v small ' + S[1]}><${Icon} n=${S[2]} s=${16} /><span>${S[0]}</span></span>
      <${Menu} label=${`Дарси ${l.number}`} items=${[['play', 'Кушо', '#/live/' + l.id], l.status !== 'planned' && ['chart', 'Ҳисобот', '#/report/' + l.id], templates.length > 0 && ['package', 'Дарси омода гузор', () => setPick(l)]]} />
    </div>`; })}
    ${pick && html`<${Modal} title="Дарси омода" onClose=${() => setPick(null)}><p class="muted">${`Ба ҷои дарси ${pick.number} — «${pick.title}»`}</p>
      <div class="rows">${templates.map(t => html`<button class="rw" onClick=${() => apply(pick.id, t.id)}><span class="grow"><span class="t1">${t.title}</span><span class="t2">${`${TOPIC[t.topic] || t.topic} · ${t.steps.length} қадам`}</span></span><${Icon} n="right" cls="go" /></button>`)}</div><//>`}
  </div>`;
}

function StudentsTab({ g, reload }) {
  const [err, setErr] = useState(null); const [pw, setPw] = useState(null); const [parent, setParent] = useState(null);
  const gid = g.group.id, M = memberApi(gid);
  const act = async (fn, msg) => { setErr(null); try { await fn(); msg && toast(msg, OK); reload(true); } catch (e) { setErr(e.message); } };
  const resetPw = async m => { if (!await ask({ title: 'Пароли нав', text: `Барои ${m.name} пароли нав созем? Пароли кӯҳна дигар кор намекунад.`, ok: 'Пароли нав соз' })) return; try { const r = await api(`/api/groups/${gid}/members/${m.id}/password`, { method: 'POST' }); setPw({ ...r, name: m.name }); } catch (e) { setErr(e.message); } };
  const remove = async m => { if (await ask({ title: 'Хориҷ кардан', text: `${m.name}-ро аз гурӯҳ хориҷ кунем?`, ok: 'Хориҷ кун', danger: true })) act(() => M.remove(m.id)); };
  const drop = async () => { if (!await ask({ title: 'Гурӯҳро нест кардан', text: 'Гурӯҳ бо дарсҳо ва журналаш нест мешавад. Ҳисоби шогирдон мемонад. Инро баргардондан мумкин нест.', input: { label: `Барои нест кардан номи гурӯҳро нависед: ${g.group.name}`, must: g.group.name }, ok: 'Нест кун', danger: true })) return; try { await api('/api/groups/' + gid, { method: 'DELETE' }); toast('Гурӯҳ нест карда шуд.', OK); location.hash = '#/'; } catch (e) { toast(e.message, BAD); } };
  const pending = g.members.filter(m => m.status === 'pending'), active = g.members.filter(m => m.status === 'active');
  const blocked = active.flatMap(m => (m.exam_blocked || []).map(b => ({ m, b })));
  return html`<div class="grid2 studs">
    <div class="col">
      ${blocked.length > 0 && html`<section class="att bad" role="alert"><div class="att-h"><h2><${Icon} n="ban" />Дар имтиҳон блок шудаанд</h2></div>
        <div class="rows">${blocked.map(({ m, b }) => html`<div class="rw blk"><div class="grow"><span class="t1">${m.name}</span><span class="t2">${b.title}</span>${b.reasons?.length ? html`<span class="t2">Сабаби блок:</span><${ExamReasons} reasons=${b.reasons} />` : ''}</div>
          <button class="btn sm p" onClick=${() => act(() => api(`/api/lessons/${b.lesson_id}/unblock`, { method: 'POST', body: { user_id: m.id } }), `Блоки ${m.name} бардошта шуд.`)}>Блокро бардор</button></div>`)}</div></section>`}
      ${pending.length > 0 && html`<section class="att"><div class="att-h"><h2><${Icon} n="userplus" />Дархостҳои нав</h2></div>
        <div class="rows">${pending.map(m => html`<div class="rw two"><span class="grow"><span class="t1">${m.name}</span><span class="t2 mono">${m.login}</span></span>
          <button class="btn sm ghost" onClick=${() => act(() => M.remove(m.id))}>Рад кун</button><button class="btn sm p" onClick=${() => act(() => M.accept(m.id), 'Шогирд ба гурӯҳ илова шуд.')}>Қабул кун</button></div>`)}</div></section>`}
      <${Sec} title="Шогирдони гурӯҳ" aside=${active.length ? html`<a class="lnk" href=${`/api/groups/${gid}/export.csv`} download><${Icon} n="download" s=${16} /><span>Натиҷаҳо ба Excel</span></a>` : ''}>
        ${err && html`<div class="err" role="alert"><${Icon} n="alert" s=${16} />${err}</div>`}
        ${!active.length ? html`<p class="muted">Ҳанӯз шогирд нест.</p>` : html`<ol class="rows people">${active.map((m, i) => html`<li class="rw" key=${m.id}><span class="ls-n tnum">${i + 1}</span>
          <a class="grow" href=${`#/g/${gid}/s/${m.id}`}><span class="t1">${m.name}</span><span class="t2 mono">${m.login}</span></a>
          ${(m.exams || []).map(e => html`<span class=${'v small ' + (e.blocked ? 'v-bad' : 'v-warn')} title=${e.title}><${Icon} n=${e.blocked ? 'ban' : 'alert'} s=${16} /><span>${e.blocked ? 'Блок' : `${e.count}/3`}<span class="long"> · ${e.title}</span></span></span>`)}
          <${Menu} label=${m.name} items=${[['chart', 'Пешрафт', `#/g/${gid}/s/${m.id}`], ['family', 'Волидон', () => setParent(m)], ['key', 'Пароли нав', () => resetPw(m)], ['userx', 'Хориҷ кун', () => remove(m), 'bad']]} /></li>`)}</ol>`}<//>
    </div>
    <div class="col">
      <${Sec} title="Илова кардани шогирд"><p class="small muted">Шогирд аввал худаш дар саҳифаи воридшавӣ «Сабти ном» мекунад. Баъд логини ӯро ин ҷо нависед.</p>
        <${AddByLogin} gid=${gid} reload=${reload} msg="Шогирд ба гурӯҳ илова шуд." /><//>
      <${Sec} title="Рамзи даъват"><${InviteCode} code=${g.group.invite_code} />
        <p class="small muted">Шогирд бо ин рамз дархост мефиристад; шумо онро дар «Дархостҳои нав» қабул мекунед.</p>
        <button class="btn sm" onClick=${async () => { if (await ask({ title: 'Рамзи нав', text: 'Рамзи кӯҳна дигар кор намекунад. Иваз кунем?', ok: 'Рамзро иваз кун' })) act(() => api(`/api/groups/${gid}/invite`, { method: 'POST' }), 'Рамзи нав сохта шуд.'); }}><${Icon} n="reset" s=${16} />Рамзро иваз кун</button><//>
      <button class="btn sm danger ghost dropg" onClick=${drop}><${Icon} n="trash" s=${16} />Гурӯҳро нест кун</button>
    </div>
    ${parent && html`<${ParentAccount} s=${parent} onClose=${() => setParent(null)} />`}
    ${pw && html`<${Modal} title=${'Пароли нав: ' + pw.name} onClose=${() => setPw(null)}>
      <${PwCard} login=${pw.login} password=${pw.password} testid="newpw" />
      <p class="muted">Инро ба шогирд гӯед ё нависед. Пароли кӯҳна дигар кор намекунад. Шогирд баъд дар «Ҳисоби ман» пароли худро гузошта метавонад.</p>
      <div class="ask-b"><button class="btn" onClick=${() => setPw(null)}>Пӯшидан</button><button class="btn p" onClick=${() => copyText(`Логин: ${pw.login}\nПарол: ${pw.password}`, 'Нусха бардошта шуд.')}><${Icon} n="copy" />Нусха бардор</button></div><//>`}
  </div>`;
}
// ───── Вазифаи хонагӣ ─────
export function AssignmentForm({ g, problems, preset = [], lessonId, onDone }) {
  const tomorrow = new Date(Date.now() + 5 * 3600000 + 86400000).toISOString().slice(0, 10);
  const [f, setF] = useState({ title: 'Вазифаи хонагӣ', ids: preset, date: tomorrow, time: '20:00' });
  const [err, setErr] = useState(null); const [busy, setBusy] = useState(false);
  const [q, setQ] = useState(''); const nq = q.trim().toLowerCase();
  const pub = problems.filter(p => p.version > 0 && !p.lessonOnly);
  const toggle = id => setF(x => ({ ...x, ids: x.ids.includes(id) ? x.ids.filter(i => i !== id) : [...x.ids, id] }));
  const send = async e => { e.preventDefault(); setErr(null); setBusy(true); try { await api(`/api/groups/${g.group?.id || g.id}/assignments`, { method: 'POST', body: { title: f.title, problem_ids: f.ids, due_local: `${f.date}T${f.time}`, lesson_id: lessonId } }); toast('Вазифа ба гурӯҳ фиристода шуд.', OK); onDone?.(); } catch (x) { setErr(x.message); } finally { setBusy(false); } };
  return html`<form class="form" onSubmit=${send}>
    <div class="form3 hwf"><label class="f">Ном<input class="i" value=${f.title} onInput=${e => setF({ ...f, title: e.target.value })} /></label>
      <label class="f">Муҳлат: сана<input class="i" type="date" value=${f.date} onInput=${e => setF({ ...f, date: e.target.value })} /></label>
      <label class="f">соат (Душанбе)<input class="i" type="time" value=${f.time} onInput=${e => setF({ ...f, time: e.target.value })} /></label></div>
    <div class="fld lead-ic"><${Icon} n="search" /><input class="i" type="search" placeholder="Ҷустуҷӯи масъала аз рӯи ном…" value=${q} onInput=${e => setQ(e.target.value)} aria-label="Ҷустуҷӯи масъала" /></div>
    <div class="pickgrid">${TOPIC_KEYS.map(k => { const ps = pub.filter(p => p.topic === k && (!nq || p.title.toLowerCase().includes(nq) || f.ids.includes(p.id))); return ps.length ? html`<fieldset><legend>${`${TOPIC[k]} (${ps.length})`}</legend>${ps.map(p => html`<label class="ck"><input type="checkbox" checked=${f.ids.includes(p.id)} onChange=${() => toggle(p.id)} /><span>${p.title}</span></label>`)}</fieldset>` : null; })}</div>
    ${err && html`<div class="err" role="alert"><${Icon} n="alert" s=${16} />${err}</div>`}
    <div class="pick-b"><button class="btn p" disabled=${busy || !f.ids.length}>${`Ба гурӯҳ фирист (${f.ids.length})`}</button></div>
  </form>`;
}
/** Ҳолати як масъалаи вазифа — танҳо нишона (матн дар title ва барои экранхон) */
const AsgDot = ({ s, at }) => { const S = STATE[s] || STATE.not_started, t = S[0] + (at ? ` · ${fDateTime(at)}` : ''); return html`<span class=${'v ' + S[1]} role="img" aria-label=${t} title=${t}><${Icon} n=${s === 'not_started' ? 'minus' : S[2]} /></span>`; };
function HomeworkTab({ g, problems, reload }) {
  const [open, setOpen] = useState(false);
  const add = html`<button class="btn p" onClick=${() => setOpen(true)}><${Icon} n="plus" />Вазифаи нав</button>`;
  return html`<div>
    ${!g.assignments.length ? html`<${Empty} title="Вазифа нест" icon="book">Пас аз дарс масъалаҳоро бо муҳлат ба гурӯҳ фиристед.<div>${add}</div><//>` : html`<div class="tab-act"><span class="muted">${`${g.assignments.length} вазифа`}</span>${add}</div>`}
    ${g.assignments.map(a => { const ps = a.students[0]?.problems || [], done = a.students.filter(s => s.problems.every(p => p.solved_at || p.state === 'submitted' || p.state === 'late')).length;
      return html`<${Sec} title=${a.title} aside=${html`<span class="v v-warn"><${Icon} n="clock" s=${16} />муҳлат: ${fWeekday(a.due_at)}, ${fDateTime(a.due_at)} (Душанбе)</span>`} key=${a.id}>
        <p class="hw-sum">${`${done} аз ${a.students.length} шогирд пурра супорид`}</p>
        <div class="tscroll"><table class="t mx"><thead><tr><th>Шогирд</th>${ps.map(p => html`<th><span>${shy(p.title)}</span></th>`)}</tr></thead>
          <tbody>${a.students.map(s => html`<tr><th scope="row"><a href=${`#/g/${g.group.id}/s/${s.id}`}>${s.name}</a></th>${s.problems.map(p => html`<td><${AsgDot} s=${p.state} at=${p.solved_at} /></td>`)}</tr>`)}</tbody></table></div><//>`; })}
    ${g.assignments.length > 0 && html`<div class="legend">${Object.entries(STATE).map(([k, [t, c, ic]]) => html`<span class=${'v small ' + c}><${Icon} n=${k === 'not_started' ? 'minus' : ic} s=${16} />${t}</span>`)}</div>`}
    ${open && html`<${Modal} title="Вазифаи хонагӣ" onClose=${() => setOpen(false)} wide><${AssignmentForm} g=${g} problems=${problems} onDone=${() => { setOpen(false); reload(true); }} /><//>`}
  </div>`;
}

// ───── Кӯшишҳое, ки рақам аз онҳо ҳисоб шудааст ─────
export function AttemptsModal({ title, ids, onClose }) {
  const [{ data, loading, error }] = useLoad(() => api(`/api/attempts?ids=${ids.join(',')}`), [ids.join(',')]);
  const [open, setOpen] = useState(null);
  const [sub, setSub] = useState(null);
  useEffect(() => { if (!open) return setSub(null); let on = true; api(`/api/submissions/${open}`).then(r => on && setSub(r), e => toast(e.message, BAD)); return () => { on = false; }; }, [open]);
  return html`<${Modal} title=${title} onClose=${onClose} wide>
    ${loading ? html`<${Loading} inline />` : error ? html`<${ErrorBox} error=${error} />` : !data.length ? html`<p class="muted">Кӯшиш нест.</p>` : html`
      <p class="muted small">${`${data.length} кӯшиш. Барои дидани код сатрро пахш кунед.`}</p>
      <table class="t att-t"><thead><tr><th>Шогирд</th><th>Масъала</th><th>Кӯшиш</th><th>Вақт</th><th>Натиҷа</th><th>Тестҳои афтода</th></tr></thead>
      <tbody>${data.map(a => html`<tr class=${'click' + (open === a.id ? ' on' : '')} key=${a.id} tabindex="0" onKeyDown=${e => { if (e.key === 'Enter') setOpen(open === a.id ? null : a.id); }} onClick=${() => setOpen(open === a.id ? null : a.id)}>
        <td class="at-n">${a.user?.name}</td><td class="at-p">${a.problem_title} <span class="muted small">в.${a.problem_version}</span></td><td class="at-k tnum">№${a.number}</td><td class="at-w tnum">${fTime(a.created_at)}</td>
        <td class="at-v">${a.verdict ? html`<${Verdict} v=${a.verdict} extra=${['CE', 'SE'].includes(a.verdict) ? '' : `${a.passed}/${a.total}`} />` : '…'}</td><td class="at-g">${(a.failedTags || []).join(', ')}</td></tr>`)}</tbody></table>
      ${sub && html`<div class="at-code"><h3>${sub.user?.name} · ${`кӯшиши №${sub.number}`}</h3><${CodeView} code=${sub.code} comments=${sub.comments} /></div>`}`}
  <//>`;
}

// ───── Ҳисоботи дарс ─────
export function Report({ id }) {
  const [{ data, loading, error }, reload] = useLoad(() => Promise.all([api(`/api/lessons/${id}/report`), api('/api/problems')]), [id]);
  const [drill, setDrill] = useState(null);
  const [hw, setHw] = useState(false);
  useEvents(ev => { if (ev.type === 'activity' || ev.type === 'help') reload(true); }, [id]);
  if (loading) return html`<${Loading} />`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const [r, problems] = data, H = r.hardest, R = r.repeat;
  // Рақам — тугма: пахш кунед, кӯшишҳое, ки он аз онҳо ҳисоб шудааст, кушода мешаванд
  const N = ({ ids, children, title }) => ids?.length ? html`<button class="num" onClick=${() => setDrill({ ids, title })}>${children}</button>` : html`<span class="num0">${children}</span>`;
  const hwPreset = JSON.parse(r.lesson.homework_problem_ids || '[]');
  return html`<div class="page report">
    <a href=${'#/live/' + id} class="lnk back"><${Icon} n="left" /><span>Ба дарс</span></a>
    <header class="ph"><div><div class="kicker">Ҳисоботи дарс</div><h1>${r.lesson.title}</h1></div><div class="acts"><button class="btn p" onClick=${() => setHw(true)}><${Icon} n="send" />Вазифаи хонагӣ фирист</button></div></header>
    <div class="qs">
      <section class="card q"><h2>Кадом масъала мушкил буд?</h2>
        ${H ? html`<div class="q-a">${H.problem.title}</div>
          <p><${N} ids=${H.subIds.stuck} title=${`Кӯшишҳои шогирдоне, ки «${H.problem.title}»-ро ҳал накарданд`}>${H.stuck}</${N}> аз ${H.attempted} шогирди кӯшишкарда ҳанӯз ҳал накардаанд.
          Ҳамагӣ <${N} ids=${H.subIds.failed} title="Ҳамаи кӯшишҳои нодуруст">${H.failed}</${N}> кӯшиши нодуруст.</p>` : html`<p class="muted">Ҳанӯз кӯшиш нест.</p>`}</section>
      <section class="card q"><h2>Кӣ ҳанӯз ёрӣ мехоҳад?</h2>
        ${r.needHelp.length ? html`<div class="q-a"><${N} ids=${r.needHelp.flatMap(n => n.subIds)} title="Кӯшишҳои шогирдони ниёзманд ба ёрӣ">${r.needHelp.length}</${N}> шогирд</div>
          <ul class="q-l">${r.needHelp.map(n => html`<li><${N} ids=${n.subIds} title=${'Кӯшишҳои ' + n.user.name}>${n.user.name}</${N}><small>${n.reasons.join('; ')}</small></li>`)}</ul>`
          : html`<p class="muted">Ҳама масъалаҳои кӯшишкардаро ҳал карданд ва дархости ёрӣ нест.</p>`}</section>
      <section class="card q"><h2>Дарси оянда чиро такрор кунам?</h2>
        ${R ? html`<div class="q-a">${R.topic}${R.tag ? `\u00A0— «${R.tag}»` : ''}</div>
          <p><${N} ids=${R.subIds} title=${`Кӯшишҳое, ки тестҳои «${R.tag || ''}»-ро нагузаштанд`}>${R.count}</${N}> шогирд ${R.tag ? html`аз тестҳои бахши «${R.tag}» нагузаштаанд` : 'масъаларо ҳал накардаанд'}.</p>
          ${R.practice.length > 0 && html`<p class="muted">Машқ барои такрор: ${R.practice.map(p => p.title).join(', ')}</p>`}`
          : html`<p class="muted">Аз натиҷаҳо мушкилии такрорӣ дида намешавад.</p>`}</section>
    </div>
    <${Sec} title="Масъалаҳои дарс" aside=${html`<span class="legend"><span><i class="k-ok"></i>Ҳал карданд</span><span><i class="k-bad"></i>Ҳанӯз не</span><span><i></i>Кӯшиш накарданд</span></span>`}>
      <div class="tscroll"><table class="t rp"><thead><tr><th>Масъала</th><th></th><th class="r">Кӯшиш карданд</th><th class="r">Ҳал карданд</th><th class="r">Ҳанӯз не</th><th class="r">Кӯшишҳо</th><th class="r">Нодуруст</th></tr></thead>
      <tbody>${r.problems.map(p => { const all = p.participants || 0, w = v => `width:${all ? (100 * v) / all : 0}%`; return html`<tr><td><b>${p.problem.title}</b></td>
        <td class="rp-b"><span class="stack" role="img" aria-label=${`${p.solved} ҳал карданд, ${p.stuck} ҳанӯз не, аз ${all}`}><i class="k-ok" style=${w(p.solved)}></i><i class="k-bad" style=${w(p.stuck)}></i></span></td>
        <td class="r"><small class="lb">Кӯшиш карданд</small>${p.attempted} / ${all}</td>
        <td class="r"><small class="lb">Ҳал карданд</small><${N} ids=${p.subIds.solved} title="Кӯшишҳои дуруст">${p.solved}</${N}></td><td class="r"><small class="lb">Ҳанӯз не</small><${N} ids=${p.subIds.stuck} title="Кӯшишҳои шогирдони ҳалнакарда">${p.stuck}</${N}></td>
        <td class="r"><small class="lb">Кӯшишҳо</small><${N} ids=${p.subIds.all} title="Ҳамаи кӯшишҳо">${p.attempts}</${N}></td><td class="r"><small class="lb">Нодуруст</small><${N} ids=${p.subIds.failed} title="Кӯшишҳои нодуруст">${p.failed}</${N}></td></tr>`; })}</tbody></table></div><//>
    <div class="grid2">
      <div class="col">${r.summary.tags.length > 0 && html`<${Sec} title="Аз рӯи тамғаи тестҳо"><ul class="rows">${r.summary.tags.map(t => html`<li class="rw"><span class="fig"><${N} ids=${t.subIds} title=${'Тамға: ' + t.tag}>${t.count}</${N}></span><span class="grow"><span class="t1">${`шогирд ҳоло аз тестҳои бахши «${t.tag}» нагузаштаанд`}</span><span class="t2">${t.problems.join(', ')}</span></span></li>`)}</ul><//>`}</div>
      <div class="col"><${FeedbackSummary} lid=${id} /></div>
    </div>
    ${drill && html`<${AttemptsModal} title=${drill.title} ids=${drill.ids} onClose=${() => setDrill(null)} />`}
    ${hw && html`<${Modal} title="Вазифаи хонагӣ барои гурӯҳ" onClose=${() => setHw(false)} wide><${AssignmentForm} g=${{ id: r.lesson.group_id }} problems=${problems} preset=${hwPreset} lessonId=${r.lesson.id} onDone=${() => setHw(false)} /><//>`}
  </div>`;
}

// ───── Пешрафти як шогирд: ҳафта → рӯз → синфӣ / хонагӣ / иловагӣ ─────
const SP_SETS = [['class', 'Синфӣ'], ['home', 'Хонагӣ'], ['extra', 'Иловагӣ']];
const SP_EXAM = { class: 'A', home: 'B', extra: 'Мураккаб' };
const nSolved = ps => ps.filter(p => p.solved).length;
const allOf = d => SP_SETS.flatMap(([k]) => d.sets[k]);
export function StudentProgress({ gid, uid }) {
  const [{ data, loading, error }, reload] = useLoad(() => api(`/api/groups/${gid}/students/${uid}`), [gid, uid]);
  const [open, setOpen] = useState(null);
  const [exp, setExp] = useState({});
  useEvents(ev => { if ((ev.type === 'activity' || ev.type === 'exam') && Number(ev.user_id) === Number(uid)) reload(true); }, [uid]);
  if (loading) return html`<${Loading} />`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const { student, days, other, help, assignments } = data;
  const openDays = days.filter(d => d.opened), lastOpen = openDays.at(-1);
  const total = openDays.reduce((a, d) => a + allOf(d).length, 0), solved = openDays.reduce((a, d) => a + nSolved(allOf(d)), 0);
  const isExp = d => exp[d.id] ?? d.id === lastOpen?.id;
  const weeks = [];
  for (const d of days) (weeks[d.week - 1] ||= { week: d.week, days: [] }).days.push(d);
  return html`<div class="page sprog">
    <a href=${`#/g/${gid}?tab=students`} class="lnk back"><${Icon} n="left" /><span>Шогирдон</span></a>
    <header class="ph"><div><div class="kicker mono">${student.login}</div><h1>${student.name}</h1></div>
      <div class="sp-f"><span class="fig"><${Num} v=${total ? Math.round((100 * solved) / total) : 0} /><small>%</small></span><span class="small"><b data-testid="sp-total">${`${solved} аз ${total} ҳал шуд`}</b><span class="muted">${`дар ${openDays.length} рӯзи кушода`}</span></span></div></header>
    <div class="grid2">
      <div class="col">
        ${weeks.filter(Boolean).map(w => { const body = html`<div class="rows">${w.days.map(d => { const ps = allOf(d), sv = nSolved(ps), on = isExp(d), ex = d.kind === 'exam';
          return html`<div class=${'spday' + (d.opened ? '' : ' closed') + (on ? ' on' : '')} key=${d.id}>
            <button class="rw" aria-expanded=${on ? 'true' : 'false'} onClick=${() => setExp({ ...exp, [d.id]: !on })}>
              <span class="grow"><span class="t1">${d.title}</span><span class="t2">${ex ? 'Имтиҳон' : `Рӯзи ${d.day}`}${d.exam?.finished ? ` · ${sv * 10}/${ps.length * 10} хол` : ''}${d.exam && !d.exam.finished && d.exam.accepted && !d.exam.blocked ? ' · дар имтиҳон' : ''}</span></span>
              ${d.exam?.blocked ? html`<span class="v v-bad small"><${Icon} n="ban" s=${16} />Блок</span>` : ''}
              ${!d.opened ? html`<span class="v v-none small"><${Icon} n="lock" s=${16} />Пӯшида</span>` : html`<span class=${ex ? 'sp-m ex' : 'sp-m'}>${SP_SETS.map(([k, n]) => d.sets[k].length ? html`<span class="smt"><span class="smt-n">${ex ? SP_EXAM[k] : n}</span><${Meter} done=${nSolved(d.sets[k])} total=${d.sets[k].length} label=${n} /><span class="smt-c tnum">${`${nSolved(d.sets[k])}/${d.sets[k].length}`}</span></span>` : '')}</span>`}
              <${Icon} n="open" cls="spc" /></button>
            ${on && html`<div class="spday-b">${SP_SETS.map(([k, n]) => d.sets[k].length ? html`<h3>${ex ? `Қисми ${SP_EXAM[k]}` : n} <small class="muted tnum">${`${nSolved(d.sets[k])}/${d.sets[k].length}`}</small></h3><${ProbRows} ps=${d.sets[k]} onOpen=${setOpen} />` : '')}</div>`}
          </div>`; })}</div>`;
          return w.days.some(d => d.opened) ? html`<${Sec} title=${`Ҳафтаи ${w.week}`} key=${w.week}>${body}<//>`
            : html`<details class="wkc" key=${w.week}><summary><h2>${`Ҳафтаи ${w.week}`}</h2><span class="v v-none small"><${Icon} n="lock" s=${16} />Пӯшида</span></summary>${body}</details>`; })}
        ${other.length > 0 && html`<${Sec} title="Масъалаҳои дигар (машқ)"><${ProbRows} ps=${other} onOpen=${setOpen} /><//>`}
      </div>
      <div class="col">
        <${Sec} title="Вазифаҳои хонагӣ">${!assignments.length ? html`<p class="muted">Вазифаи иловагӣ нест. Вазифаи хонагии ҳар рӯз дар чап, дар бахши «Хонагӣ».</p>` : assignments.map(a => html`<div class="asg-s"><b>${a.title}</b> <span class="muted small">то ${fDateTime(a.due_at)}</span>${a.problems.map(p => html`<div class="asg-p"><span>${p.title}</span><${AsgDot} s=${p.state} /></div>`)}</div>`)}<//>
        <${Sec} title="Дархостҳои ёрӣ">${!help.length ? html`<p class="muted">Дархост набуд.</p>` : html`<ul class="rows">${help.map(h => html`<li class="rw"><span class="grow"><span class="t1">«${h.question}»</span><span class="t2">${fDateTime(h.created_at)} · ${h.status === 'done' ? 'анҷом ёфт' : h.status === 'taken' ? 'гирифта шуд' : 'интизор'}</span></span></li>`)}</ul>`}<//>
      </div>
    </div>
    ${open && html`<${AttemptsModal} title="Кӯшиши охирин" ids=${[open.id]} onClose=${() => setOpen(null)} />`}
  </div>`;
}
const ProbRows = ({ ps, onOpen }) => html`<ol class="probs">${ps.map((p, j) => { const T = p.last_id ? 'button' : 'div'; return html`<li><${T} class="pr" onClick=${p.last_id ? () => onOpen({ id: p.last_id }) : undefined}><span class="pr-n tnum">${j + 1}</span><span class="pr-t">${p.title}</span>
  <span class="pr-s">${p.solved ? html`<span class="v v-ok"><${Icon} n="check" s=${16} />Ҳал шуд</span>` : p.last ? html`<${Verdict} v=${p.last.verdict} extra=${p.last.verdict === 'CE' ? '' : `${p.last.passed}/${p.last.total}`} />` : html`<span class="v v-none">Оғоз нашуд</span>`}</span>
  <span class="pr-m tnum">${p.attempts ? `${p.attempts} кӯшиш` : ''}${p.solved_at ? ` · ${fDateTime(p.solved_at)}` : ''}</span></${T}></li>`; })}</ol>`;
