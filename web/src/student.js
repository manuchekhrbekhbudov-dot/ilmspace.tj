// Саҳифаҳои шогирд
import { html, useState, api, useLoad, useEvents, Loading, ErrorBox, Empty, CodeView, fTime, fDate, fDateTime, fWeekday, TOPIC, toast, Countdown, serverNow, useTick, store } from './lib.js';
import { Icon, Stage, Sec, Meter, Num, Links, weekPhoto } from './ui.js';
import { FeedbackCard, StudentGuide } from './extras.js';
const S_LINKS = [['#/course', 'course', 'Нақшаи курс'], ['#/journal', 'journal', 'Холҳои ман'], ['#/problems', 'problems', 'Масъалаҳо'], ['#/profile', 'settings', 'Танзимот']];

/** Ҳолати вазифа: матн, ранг, нишона */
export const STATE = {
  submitted: ['Супорида шуд', 'v-ok', 'check'], late: ['Дер супорида шуд', 'v-warn', 'clock'],
  started: ['Оғоз шуд, ҳанӯз ҳал нашуд', 'v-info', 'mid'], not_started: ['Оғоз нашудааст', 'v-none', 'circle'],
};
export const AsgState = ({ s }) => html`<span class=${'v small ' + STATE[s][1]}><${Icon} n=${STATE[s][2]} s=${16} />${STATE[s][0]}</span>`;
const VAR = { class: 'A', home: 'B', extra: 'Мураккаб' };

export function StudentHome({ user }) {
  const [{ data, loading, error }, reload] = useLoad(() => api('/api/student/home'));
  useEvents(ev => { if (['lesson', 'membership', 'assignment', 'submission'].includes(ev.type)) reload(true); });
  if (loading) return html`<${Loading} />`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const active = data.groups.filter(g => g.status === 'active');
  const pending = data.groups.filter(g => g.status === 'pending');
  const first = user.name.trim().split(/\s+/)[0];
  if (!active.length) return html`<${JoinCard} pending=${pending} onDone=${reload} login=${user.login} first=${first} />`;
  const L = data.todayLesson, C = data.continue, A = data.nearestAssignment, hw = data.homework || [];
  const open = L && L.opened && L.kind !== 'exam';
  return html`<${StudentStage} first=${first} L=${L} reload=${reload} />
  <div class="page home2 shome">
    ${error && html`<${ErrorBox} error=${error} retry=${reload} />`}
    ${open && html`<${TodaySteps} L=${L} />`}
    ${open && (L.isToday || L.status === 'live') && html`<${FeedbackCard} key=${L.id} lesson=${L} />`}
    ${pending.length > 0 && html`<div class="notice info">Дархост ба гурӯҳи <b>${pending.map(p => p.name).join(', ')}</b> интизори тасдиқи устод аст.</div>`}
    <div class="grid2">
      <div class="col">
        ${C && html`<${Sec} title="Аз ҷои охирин идома деҳ"><div class="rows"><a class="rw" href=${'#/p/' + C.problem_id}>
          <span class="grow"><span class="t1">${C.title}</span><span class="t2">${C.topic} · ${C.last ? `кӯшиши №${C.last.number}${C.last.verdict ? ' — ' + (C.last.verdict === 'AC' ? 'дуруст' : 'нодуруст') : ''}` : 'ҳанӯз фиристода нашуд'}</span></span>
          <span class="lnk"><span>Идома деҳ</span></span><${Icon} n="right" cls="go" /></a></div><//>`}
        <${Sec} title="Вазифаҳои хонагии боқимонда">
          ${hw.length > 0 && html`<div class="rows">${hw.map(h => html`<a class="rw hwrow" href=${`#/set/${h.lesson_id}/home`}><span class="grow"><span class="t1">${h.title}</span><span class="t2">${`Ҳ${h.week} · Рӯзи ${h.day}`}</span></span><${Meter} done=${h.solved} total=${h.total} /><span class="tnum">${h.solved}/${h.total}</span><${Icon} n="right" cls="go" /></a>`)}</div>`}
          ${A && html`<div class="asg"><div class="asg-h"><h3>${A.title}</h3><span class="v v-warn small"><${Icon} n="clock" s=${16} />муҳлат: ${fWeekday(A.due_at)}, ${fDateTime(A.due_at)} (вақти Душанбе)</span></div>
            <div class="rows">${A.problems.map(p => html`<a class="rw" href=${'#/p/' + p.problem_id}><span class="grow t1">${p.title}</span><${AsgState} s=${p.state} /><${Icon} n="right" cls="go" /></a>`)}</div></div>`}
          ${!A && !hw.length && html`<p class="muted">Ҳамаи вазифаҳои хонагии рӯзҳои кушода иҷро шудаанд.</p>`}<//>
      </div>
      <div class="col">
        <${Sec} title="Пешрафт аз рӯи мавзӯъ" aside=${html`<a href="#/problems">Ҳамаи масъалаҳо</a>`}>
          <ul class="prog">${data.progress.map(p => html`<li><span class="pg-t">${p.title}</span><span class="pg-n tnum">${`${p.solved} аз ${p.total} ҳал шуд`}</span><span class=${'bar' + (p.solved >= p.total ? ' full' : '')}><i style=${`--v:${p.total ? (100 * p.solved) / p.total : 0}%`}></i></span></li>`)}</ul><//>
        ${data.recommendation && html`<${Sec} title="Машқи навбатӣ"><h3>${data.recommendation.title}</h3><p class="muted">${data.recommendation.reason}</p><a class="btn" href=${'#/p/' + data.recommendation.problem_id}>Кушо</a><//>`}
        ${data.assignments.length > 1 && html`<${Sec} title="Ҳамаи вазифаҳо">${data.assignments.map(a => html`<div class="asg-s"><b>${a.title}</b> <span class="muted small">то ${fDateTime(a.due_at)}</span>${a.problems.map(p => html`<div class="asg-p"><a href=${'#/p/' + p.problem_id}>${p.title}</a><${AsgState} s=${p.state} /></div>`)}</div>`)}<//>`}
      </div>
    </div>
    <${Links} items=${S_LINKS} />
  </div>`;
}

/** Дарси имрӯз — саҳнаи асосии саҳифа: номи дарс, вақт ва як амали асосӣ */
function StudentStage({ first, L, reload }) {
  const [guide, setGuide] = useState(false);
  const [seen, setSeen] = useState(() => store.get('guideSeen', false));
  const hide = () => { setSeen(true); store.set('guideSeen', true); };
  const show = () => { setGuide(true); hide(); };
  const now = new Date().toISOString();
  const when = L ? `${fWeekday(L.scheduled_at)}, ${fDate(L.scheduled_at)}, ${fTime(L.scheduled_at)}` : '';
  const timed = L?.kind === 'exam' && L.exam_start && !L.exam?.finished && !L.exam?.blocked;
  const cur = L?.currentStep, go = cur > 1 ? 'Идома деҳ' : 'Оғоз кун';
  const sets = L?.opened && L.kind !== 'exam' ? TSTEPS.filter(([k]) => L.sets?.[k]?.total) : [];
  const next = sets.find(([k]) => L.sets[k].solved < L.sets[k].total), allDone = sets.length > 0 && !next, inClass = !next || next[0] === 'class';
  return html`<${Stage} photo=${weekPhoto(Math.ceil((L?.number || 1) / 6))} kicker=${html`<span class="cap1">${fWeekday(now)}, ${fDate(now)}</span><span>${`Салом, ${first}!`}</span>`} title=${L ? L.title : 'Имрӯз дарс нест'}>
    <div class="st-when">${!L ? 'Аз ҷои охирин идома деҳ ё машқ кун.' : L.kind === 'exam' ? html`<${Icon} n="shield" /><span>Имтиҳон</span><span>${when}</span>`
      : !L.opened ? html`<${Icon} n="lock" /><span>${L.isToday ? 'Дарси имрӯз' : 'Дарси навбатӣ'}</span><span>${when}</span>`
      : L.status === 'live' ? html`<span class="live-dot"></span><span class="acc">Дарс ҳозир меравад</span><span>${fTime(L.scheduled_at)}</span>`
      : html`<${Icon} n="clock" /><span>${L.isToday ? 'Дарси имрӯз' : 'Дарси навбатӣ'}</span><span>${when}</span>`}</div>
    ${!L ? html`<p class="lead">Дар ин ҷо дарсҳо, вазифаҳо ва натиҷаҳои шумо ҳастанд.</p>` : timed ? html`<${ExamClock} L=${L} reload=${reload} />`
      : !L.opened ? html`<p class="lead">Ин рӯз ҳанӯз пӯшида аст. Вақте устод онро мекушояд, масъалаҳо пайдо мешаванд.</p>`
      : L.kind === 'exam' ? html`<p class="lead">${L.exam?.blocked ? 'Шумо аз ин имтиҳон блок шудед — ба устод муроҷиат кунед.' : L.exam?.finished ? 'Шумо имтиҳонро тамом кардед. Натиҷаро бинед.' : L.exam?.variant ? `Варианти шумо: ${VAR[L.exam.variant]} — ${L.sets[L.exam.variant].total} масъала, ҳар кадом 10 хол.` : `3 вариант: A, B ва Мураккаб. Шумо танҳо якеро интихоб мекунед (ҳар вариант ${L.sets.class.total} масъала, ҳар масъала 10 хол).`}</p>`
      : html`<p class="lead">${allDone ? 'Ҳамаи масъалаҳо ҳал шуданд!' : inClass ? 'Имрӯз 3 қадам: аввал масъалаҳои синфӣ, баъд хонагӣ, баъд иловагӣ.' : 'Ҳамаи масъалаҳои синфӣ ҳал шуданд!'}</p>`}
    <div class="st-act">
      ${!L || timed || !L.opened ? '' : L.kind === 'exam' ? html`<a class="btn p lg" href=${`#/set/${L.id}/class`}>${L.exam?.finished ? 'Натиҷа' : L.exam?.accepted ? 'Идомаи имтиҳон' : 'Ба имтиҳон'}<${Icon} n="right" cls="go" /></a>`
        : L.status === 'live' ? html`<a class="btn p lg" href=${'#/lesson/' + L.id}>${go} — дарс бо устод<${Icon} n="right" cls="go" /></a>`
        : html`<a class="btn p lg" href=${`#/set/${L.id}/${inClass ? `class/${Math.max(0, (cur || 1) - 1)}` : next[0] + '/0'}`}>${allDone ? 'Кушо' : inClass ? go : next[1]}<${Icon} n="right" cls="go" /></a>`}
      <button class="lnk helpbtn" onClick=${show}><${Icon} n="help" /><span>Чӣ тавр масъала ҳал кунам?</span></button>
    </div>
    ${!seen && html`<div class="st-first"><div><b>Бори аввал ин ҷо ҳастед?</b> Дар 1 дақиқа бинед, ки масъала чӣ тавр ҳал мешавад.</div><button class="btn sm" onClick=${show}>Нишон деҳ</button><button class="tool" onClick=${hide} aria-label="Пӯшидан"><${Icon} n="x" /></button></div>`}
    ${guide && html`<${StudentGuide} onClose=${() => setGuide(false)} />`}
  <//>`;
}
function ExamClock({ L, reload }) {
  useTick(1000);
  const before = serverNow() < Date.parse(L.exam_start);
  return html`<div class="examcard"><${Countdown} to=${before ? L.exam_start : L.exam_end} label=${before ? 'То оғози имтиҳон' : 'Имтиҳон меравад — то анҷом'} size="mid" onEnd=${() => reload(true)} />
    <div class="ex-t tnum">${fTime(L.exam_start)} – ${fTime(L.exam_end)}</div>
    ${before ? html`<p class="muted">Дар вақти оғоз тугма пайдо мешавад.</p>` : html`<a class="btn p lg" href=${`#/set/${L.id}/class`}>${L.exam?.accepted ? 'Идомаи имтиҳон' : 'Ба имтиҳон ворид шав'}<${Icon} n="right" cls="go" /></a>`}</div>`;
}
/** Се қадами рӯз: синфӣ → хонагӣ → иловагӣ. Ҳар хат — як масъала. */
const TSTEPS = [['class', 'Масъалаҳои синфӣ', 'Дар дарс бо устод'], ['home', 'Вазифаи хонагӣ', 'Дар хона ҳал кунед'], ['extra', 'Иловагӣ', 'Душвортар — барои қавӣ шудан']];
function TodaySteps({ L }) {
  const sets = TSTEPS.filter(([k]) => L.sets?.[k]?.total);
  const cur = sets.find(([k]) => L.sets[k].solved < L.sets[k].total)?.[0];
  return html`<ol class="tsteps">${sets.map(([k, t, sub], i) => { const s = L.sets[k], done = s.solved === s.total, now = k === cur;
    return html`<li class=${'tstep' + (done ? ' done' : '') + (now ? ' now' : '')}><a href=${`#/set/${L.id}/${k}/${k === 'class' && L.currentStep ? Math.max(0, L.currentStep - 1) : 0}`}>
      <span class="ts-n">${done ? html`<${Icon} n="check" />` : i + 1}</span><span class="ts-t"><b>${t}</b><small>${sub}</small></span>
      <span class="ts-f"><span class="fig"><${Num} v=${s.solved} /><small>/${s.total}</small></span><${Meter} done=${s.solved} total=${s.total} /></span>
      <span class="ts-go">${done ? 'Тайёр' : now ? (s.solved ? 'Идома деҳ' : 'Оғоз') : 'Кушо'}<${Icon} n="right" cls="go" /></span></a></li>`; })}</ol>`;
}

function JoinCard({ pending, onDone, login, first }) {
  const [code, setCode] = useState(''); const [err, setErr] = useState(null); const [busy, setBusy] = useState(false);
  const join = async e => { e.preventDefault(); setBusy(true); setErr(null); try { await api('/api/join', { method: 'POST', body: { code } }); toast('Дархост фиристода шуд. Устод шуморо ба гурӯҳ илова мекунад.', { tone: 'ok' }); onDone(); } catch (x) { setErr(x.message); } finally { setBusy(false); } };
  return html`<${Stage} photo="w1" kicker=${`Салом, ${first}!`} title="Ба гурӯҳ ҳамроҳ шав" cls="tall">
    ${pending.length ? html`<div class="notice info">Дархости шумо ба гурӯҳи <b>${pending.map(p => p.name).join(', ')}</b> фиристода шуд. Вақте устод тасдиқ кунад, дарси имрӯз дар ҳамин ҷо пайдо мешавад.</div>`
      : html`<p class="lead">Рамзи даъватро аз устод гиред ё ба устод логини худро <b class="mono">${login}</b> гӯед — устод шуморо худаш илова мекунад.</p>`}
    <form onSubmit=${join} class="joinf">
      <input class="i mono" placeholder="Рамзи даъват" value=${code} onInput=${e => setCode(e.target.value)} aria-label="Рамзи даъват" autocapitalize="characters" autocomplete="off" spellcheck=${false} />
      <button class="btn p" disabled=${busy || code.trim().length < 4}>Ҳамроҳ шав</button>
    </form>
    ${err && html`<div class="err" role="alert"><${Icon} n="alert" s=${16} />${err}</div>`}
    <a class="lnk" href="#/problems"><span>То он вақт масъалаҳоро машқ кунед</span><${Icon} n="right" /></a>
  <//>`;
}

export function ProblemsList({ user }) {
  const [{ data, loading, error }, reload] = useLoad(() => api('/api/problems'));
  const [q, setQ] = useState(''); const [topic, setTopic] = useState(''); const [todo, setTodo] = useState(false); const [more, setMore] = useState({});
  if (loading) return html`<${Loading} />`;
  if (error) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const teacher = user.role === 'teacher';
  const nq = q.trim().toLowerCase();
  const shown = data.filter(p => (!topic || p.topic === topic) && (!todo || !p.solved) && (!nq || p.title.toLowerCase().includes(nq) || String(p.id) === nq));
  const groups = Object.keys(TOPIC).filter(k => !topic || k === topic).map(k => [k, shown.filter(p => p.topic === k)]).filter(([, ps]) => ps.length);
  const LIM = 24;
  return html`<div class="page">
    <header class="ph"><h1>Масъалаҳо <span class="cnt">${data.length}</span></h1>
      ${teacher && html`<div class="acts"><button class="btn p" onClick=${async () => { const r = await api('/api/problems', { method: 'POST', body: { topic: 'io' } }); location.hash = '#/problem/' + r.id + '/edit'; }}><${Icon} n="plus" />Масъалаи нав</button></div>`}</header>
    <div class="pfilter">
      <span class="fld lead-ic"><${Icon} n="search" /><input class="i" type="search" placeholder="Ҷустуҷӯ: номи масъала…" value=${q} onInput=${e => setQ(e.target.value)} aria-label="Ҷустуҷӯи масъала" data-testid="psearch" /></span>
      <div class="filters" role="group" aria-label="Мавзӯъ">
        <button class=${'fbtn' + (!topic ? ' on' : '')} aria-pressed=${!topic ? 'true' : 'false'} onClick=${() => setTopic('')}>Ҳама</button>
        ${Object.keys(TOPIC).filter(k => data.some(p => p.topic === k)).map(k => html`<button class=${'fbtn' + (topic === k ? ' on' : '')} aria-pressed=${topic === k ? 'true' : 'false'} onClick=${() => setTopic(topic === k ? '' : k)}>${TOPIC[k]}</button>`)}
        ${!teacher && html`<label class="ck only"><input type="checkbox" checked=${todo} onChange=${e => setTodo(e.target.checked)} />Танҳо ҳалнашуда</label>`}
      </div>
    </div>
    ${!groups.length && html`<${Empty} title="Чизе ёфт нашуд" icon="search">Калимаи дигарро санҷед ё филтрро тоза кунед.<//>`}
    ${groups.map(([k, ps]) => { const lim = more[k] || nq ? ps.length : LIM, n = ps.filter(p => p.solved).length; return html`<section class="ptopic" key=${k}>
      <div class="pt-h"><h2>${TOPIC[k]}</h2><div class="muted small">${teacher ? `${ps.length} масъала` : `${n} аз ${ps.length} ҳал шуд`}</div>${teacher ? '' : html`<${Meter} done=${n} total=${ps.length} />`}</div>
      <div><ul class="plist">${ps.slice(0, lim).map(p => html`<li><a href=${teacher ? `#/problem/${p.id}/edit` : `#/p/${p.id}`} class=${p.solved ? 'done' : ''}>
        <span class="pl-t">${p.title}</span><span class="pl-m">${teacher && !p.version && html`<span class="v v-warn">нашр нашудааст</span>`}${teacher && p.hasDraft && p.version > 0 && html`<span class="v v-warn">тағйироти нашрнашуда</span>`}${teacher && p.lessonOnly && html`<span>дарсӣ</span>`}<span>${p.level || ''}</span></span>
        ${p.solved ? html`<${Icon} n="check" label="Ҳал шуд" cls="pl-ok" />` : ''}</a></li>`)}</ul>
      ${ps.length > lim && html`<button class="lnk" onClick=${() => setMore({ ...more, [k]: true })}><span>${`Боз ${ps.length - lim} масъала нишон деҳ`}</span><${Icon} n="down" /></button>`}</div>
    </section>`; })}
  </div>`;
}

// Дарс аз назари шогирд: қадамҳо
export function StudentLesson({ id }) {
  const [{ data, loading, error }, reload] = useLoad(() => api(`/api/lessons/${id}`), [id]);
  const [cur, setCur] = useState(null);
  useEvents(ev => { if (ev.type === 'lesson' && Number(ev.lesson_id) === Number(id)) reload(true); if (ev.type === 'submission') reload(true); }, [id]);
  if (loading) return html`<${Loading} />`;
  if (error) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const { lesson, steps, group } = data;
  if (!steps.length) return html`<div class="page"><${Empty} title="Дар ин дарс ҳанӯз қадам нест">Устод қадамҳоро ба зудӣ илова мекунад.<//></div>`;
  const done = s => s.kind === 'problem' ? s.solved : !!s.response;
  const firstOpen = steps.findIndex(s => !done(s));
  const idx = cur ?? (firstOpen < 0 ? steps.length - 1 : firstOpen);
  const s = steps[Math.min(idx, steps.length - 1)];
  return html`<div class="page lesson">
    <header class="ph"><div><div class=${'kicker' + (lesson.status === 'live' ? ' live' : '')}><span>${group.name}</span><span>${lesson.status === 'live' ? 'Дарс ҳозир меравад' : lesson.status === 'finished' ? 'Дарс анҷом ёфт' : 'Дарс ҳанӯз оғоз нашудааст'}</span></div><h1>${lesson.title}</h1></div></header>
    <div class="ls-grid">
      <div class="steps" role="tablist" aria-label="Қадамҳо">${steps.map((x, i) => html`<button role="tab" aria-selected=${i === idx ? 'true' : 'false'} class=${'step' + (i === idx ? ' on' : '') + (done(x) ? ' done' : '')} onClick=${() => setCur(i)}><span class="n">${done(x) ? html`<${Icon} n="check" s=${16} />` : i + 1}</span><span class="st-n">${x.kind === 'problem' && x.title === 'Масъалаи синфӣ' ? x.problem?.title || x.title : x.title}</span></button>`)}</div>
      <div class="ls-main" key=${s.id}>
        ${s.kind === 'predict' && html`<${PredictStep} s=${s} onDone=${() => { setCur(idx); reload(true); }} />`}
        ${s.kind === 'quiz' && html`<${QuizStep} s=${s} onDone=${() => { setCur(idx); reload(true); }} />`}
        ${s.kind === 'problem' && html`<div class="col">
          <div class="muted">${s.title}</div><h2>${s.problem?.title}</h2>
          <p class="lead">${s.payload.mode === 'fix' ? 'Дар ин қадам барномаи тайёр хато дорад. Онро ислоҳ кунед, бо ҳамон тестҳо фиристед ва ду кӯшиши худро муқоиса кунед (ҷадвали «Кӯшишҳо»).' : 'Масъаларо худатон ҳал кунед. Аввал бо мисолҳо санҷед, баъд барои санҷиш фиристед.'}</p>
          ${s.solved ? html`<span class="v v-ok"><${Icon} n="check" />Ҳал шуд</span>` : ''}
          <div><a class=${'btn lg' + (s.solved ? '' : ' p')} href=${`#/p/${s.problem.id}?lesson=${lesson.id}`}>${s.solved ? 'Боз кушо' : 'Оғоз кун'}<${Icon} n="right" cls="go" /></a></div>
        </div>`}
        <div class="ls-nav">
          ${idx > 0 && html`<button class="btn ghost" onClick=${() => setCur(idx - 1)}><${Icon} n="left" />Қадами пешина</button>`}<div class="spacer"></div>
          ${idx < steps.length - 1 && html`<button class="btn ghost" onClick=${() => setCur(idx + 1)}>Қадами навбатӣ<${Icon} n="right" cls="go" /></button>`}
        </div>
      </div>
    </div>
  </div>`;
}

function PredictStep({ s, onDone }) {
  const [a, setA] = useState(''); const [err, setErr] = useState(null); const [busy, setBusy] = useState(false); const [res, setRes] = useState(null);
  const r = res || (s.response ? { answer: s.response.answer, correct: s.response.correct, reveal: s.reveal } : null);
  const send = async () => { setBusy(true); setErr(null); try { setRes(await api(`/api/steps/${s.id}/respond`, { method: 'POST', body: { answer: a } })); onDone(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  return html`<div class="col">
    <div class="muted">${s.title}</div><h2>${s.payload.question}</h2>
    <${CodeView} code=${s.payload.code} />
    ${s.payload.input && html`<div>Вуруд: <code>${s.payload.input.trim()}</code></div>`}
    ${!r ? html`<label class="f">Пешгӯии ту: барнома чӣ чоп мекунад?<input class="i mono" value=${a} onInput=${e => setA(e.target.value)} placeholder="Сатреро, ки чоп мешавад, нависед" /></label>
      ${err && html`<div class="notice warn">${err}</div>`}
      <div><button class="btn p lg" disabled=${busy || !a.trim()} onClick=${send}>${busy ? html`<span class="spin"></span>Код иҷро мешавад…` : 'Фирист'}</button></div>`
    : html`<div class="pair">
        <div><div class="kicker">Пешгӯии ту</div><pre class="box">${r.answer}</pre></div>
        <div><div class="kicker">Натиҷаи воқеии иҷро</div><pre class="box">${r.reveal?.stdout || '(барнома натиҷа чоп накард)'}</pre></div>
      </div>
      <div class=${'notice ' + (r.correct ? 'ok' : 'warn')}>${r.correct ? 'Пешгӯии ту дуруст баромад!' : 'Пешгӯӣ бо натиҷаи воқеӣ фарқ мекунад. Ба шарти a > b барои a = b диққат деҳ: он нодуруст аст, бинобар ин шохаи else иҷро мешавад.'}</div>`}
  </div>`;
}

function QuizStep({ s, onDone }) {
  const [a, setA] = useState(null); const [err, setErr] = useState(null); const [busy, setBusy] = useState(false); const [res, setRes] = useState(null);
  const r = res || (s.response ? { answer: s.response.answer, correct: s.response.correct, reveal: s.reveal } : null);
  const send = async () => { setBusy(true); setErr(null); try { setRes(await api(`/api/steps/${s.id}/respond`, { method: 'POST', body: { answer: String(a) } })); onDone(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  return html`<div class="col">
    <div class="muted">${s.title}</div><h2>${s.payload.question}</h2>
    <div class="opts" role="radiogroup">${s.payload.options.map((o, i) => {
      const chosen = r ? Number(r.answer) === i : a === i; const right = r && r.reveal?.correct === i;
      return html`<label class=${'opt' + (right ? ' right' : chosen && r ? ' wrong' : chosen ? ' on' : '')}>
        <input type="radio" name=${'q' + s.id} disabled=${!!r} checked=${chosen} onChange=${() => setA(i)} /><span class="mono">${o}</span>${right ? html`<span class="v v-ok"><${Icon} n="check" s=${16} />дуруст</span>` : ''}</label>`;
    })}</div>
    ${!r && html`<div><button class="btn p lg" disabled=${a === null || busy} onClick=${send}>Фирист</button></div>`}
    ${err && html`<div class="err">${err}</div>`}
    ${r && html`<div class=${'notice ' + (r.correct ? 'ok' : 'warn')}>${r.correct ? 'Дуруст!' : 'Ҷавоби дуруст дигар аст.'} ${r.reveal?.explain || ''}</div>`}
  </div>`;
}
