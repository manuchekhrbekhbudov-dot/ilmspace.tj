// «Дарси зинда» — асбоби устод назди тахта, ва ҳолати проектор
import { html, useState, useEffect, useLayoutEffect, useRef, api, useLoad, useEvents, useTick, serverNow, Loading, ErrorBox, Empty, Modal, Drawer, ask, fTime, fDate, since, toast, CodeView, VERDICT } from './lib.js';
import { Icon, LogoMark, Photo, shy } from './ui.js';
import { AttemptsModal } from './teacher.js';
import { SubmissionResult } from './result.js';

const BAD = { tone: 'bad' };
const STATUS = { planned: 'Дарс ҳанӯз оғоз нашудааст', live: 'Дарс ҳозир меравад', finished: 'Дарс анҷом ёфт' };
const KIND = { predict: 'Пешгӯӣ', problem: 'Масъала', quiz: 'Санҷиш' };

/** Ҳолати як хонаи ҷадвал: [тон, нишона, матни пурра, матни кӯтоҳ барои ҷадвали зич] */
function cellState(step, c) {
  if (step.kind !== 'problem') {
    if (!c) return ['none', '', 'Ҷавоб надод'];
    return c.correct === 1 ? ['ok', 'check', 'Дуруст'] : c.correct === 0 ? ['bad', 'x', 'Нодуруст'] : ['ok', 'check', 'Ҷавоб дод'];
  }
  if (!c || (!c.attempts && !c.pending && !c.lastSE)) return ['none', '', 'Оғоз нашуд'];
  if (c.solved) return ['ok', 'check', `Ҳал шуд · ${c.solvedAttempts} кӯшиш`, c.solvedAttempts > 1 ? c.solvedAttempts : ''];
  if (c.pending) return ['info', 'clock', 'Дар санҷиш'];
  const g = c.lastGraded;
  if (!g) return ['se', 'alert', 'Хидмат ҷавоб надод'];
  if (g.verdict === 'CE') return ['warn', 'alert', `Хатои компилятсия · ${c.attempts}`, c.attempts];
  const tag = g.failedTags[0];
  return ['bad', 'x', `${g.passed}/${g.total}${tag ? ' · ' + tag : ''}`, `${g.passed}/${g.total}`, c.attempts > 1 ? `${c.attempts} кӯшиш` : ''];
}
const solvedBy = (step, c) => !!c && (step.kind === 'problem' ? c.solved : c.correct !== 0);

/** Ҷадвали дарс: сатр — шогирд, сутун — қадам. Бо тирчаҳои клавиатура байни хонаҳо гаштан мумкин аст. */
function Board({ students, steps, cols, helpBy, onPick }) {
  const [at, setAt] = useState([0, 0]);
  const box = useRef(null);
  const cells = steps.map(s => cols.find(c => c.stepId === s.id)?.cells || {});
  const same = steps.length > 1 && steps.every(s => s.problem && s.title === steps[0].title);   // «Масъалаи синфӣ» дар ҳама сутун — такрор намекунем
  const key = e => {
    const d = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key]; if (!d) return;
    e.preventDefault();
    const r = Math.max(0, Math.min(students.length - 1, at[0] + d[0])), c = Math.max(0, Math.min(steps.length - 1, at[1] + d[1]));
    setAt([r, c]); box.current.querySelector(`[data-at="${r}-${c}"]`)?.focus();
  };
  return html`<div class=${'tscroll lv-w' + (steps.length > 12 ? ' long' : '')}><table class=${'board' + (steps.length > 5 ? ' dense' : '')} style=${`--n:${steps.length}`} ref=${box} onKeyDown=${key}>
    <thead><tr><th scope="col" class="bn">Шогирд</th>${steps.map((s, i) => { const n = students.filter(u => solvedBy(s, cells[i][u.id])).length; return html`<th scope="col" class=${s.skipped ? 'skip' : ''} key=${s.id}>
      <span class="bh-n tnum"><b>${i + 1}</b><span>${s.skipped ? 'гузаронида шуд' : `${n}/${students.length}`}</span></span>
      <span class="bh-t">${shy(s.problem && same ? s.problem.title : s.title)}${s.problem && !same ? html`<small>${shy(s.problem.title)}</small>` : ''}</span>
      <i class="bh-b" style=${`--v:${students.length ? (100 * n) / students.length : 0}%`}></i></th>`; })}</tr></thead>
    <tbody>${students.map((u, r) => html`<tr key=${u.id}><th scope="row" class="bn"><span>${u.name}${helpBy.has(u.id) ? html`<${Icon} n="hand" s=${16} label="ёрӣ" />` : ''}</span></th>
      ${steps.map((s, c) => { const [tone, icon, text, brief, tries] = cellState(s, cells[c][u.id]); return html`<td class=${'cell' + (s.skipped ? ' skip' : '')} key=${s.id}><button class=${'bc v-' + tone} data-at=${`${r}-${c}`} tabindex=${at[0] === r && at[1] === c ? 0 : -1} title="Пахш кунед: кӯшиши охир ва код" onFocus=${() => setAt([r, c])} onClick=${() => onPick({ student: u, step: s })}>
        ${icon ? html`<${Icon} n=${icon} s=${16} />` : html`<i class="bc-0"></i>`}<span class="bc-t">${text}</span>${tries ? html`<small class="bc-t">${tries}</small>` : ''}${brief ? html`<span class="bc-s tnum" aria-hidden="true">${brief}</span>` : ''}</button></td>`; })}</tr>`)}</tbody>
  </table></div>`;
}

export function LiveLesson({ id }) {
  const [{ data, loading, error }, reload] = useLoad(() => api(`/api/lessons/${id}/board`), [id]);
  const [cell, setCell] = useState(null);    // {student, step}
  const [drill, setDrill] = useState(null);
  const [steps, setSteps] = useState(false);
  const [proj, setProj] = useState(null);
  const [, tick] = useState(0);
  const t = useRef();
  useEvents(ev => {
    if (['activity', 'help', 'lesson', 'members'].includes(ev.type)) { clearTimeout(t.current); t.current = setTimeout(() => reload(true), 300); }
  }, [id]);
  useEffect(() => { const i = setInterval(() => { tick(x => x + 1); reload(true); }, 20000); return () => clearInterval(i); }, [id]);
  if (loading) return html`<${Loading} />`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const { lesson: l, group, students, steps: st, cols, summary, help } = data;
  const colOf = sid => cols.find(c => c.stepId === sid)?.cells || {};
  const helpBy = new Set(help.map(h => h.user_id));
  const act = async (url, body) => { try { await api(url, { method: 'POST', body: body || {} }); reload(true); return true; } catch (e) { toast(e.message, BAD); return false; } };
  const quiz = st.filter(s => s.kind === 'quiz' || s.kind === 'predict');
  const old = l.started_at && Date.now() - Date.parse(l.started_at) > 86400000;
  const finish = async () => { if (await ask({ title: 'Дарсро анҷом диҳем?', text: 'Баъд ҳисоботи дарс кушода мешавад.', ok: 'Анҷом деҳ' }) && await act(`/api/lessons/${l.id}/finish`)) location.hash = '#/report/' + l.id; };
  const helpCell = h => ({ student: students.find(u => u.id === h.user_id) || { id: h.user_id, name: h.name }, step: st.find(x => x.problem?.id === h.problem_id), submissionId: h.submission_id, problemId: h.problem_id });

  return html`<div class="page lvp">
    <header class="lv-h">
      <div class="lv-t"><div class="kicker"><span class=${l.status === 'live' ? 'acc' : ''}>${l.status === 'live' ? html`<i class="live-dot"></i>` : ''}${STATUS[l.status]}</span><span><a class="lv-g" href=${'#/g/' + group.id}>${group.name}</a></span></div><h1>${l.title}</h1></div>
      <div class="lv-a">
        <button class="btn" onClick=${() => setSteps(true)}><${Icon} n="rows" />Қадамҳо</button>
        <button class="btn" onClick=${() => setProj({})}><${Icon} n="projector" />Ҳолати проектор</button>
        <a class="btn" href=${'#/report/' + l.id}><${Icon} n="chart" />Ҳисобот</a>
        ${l.status === 'live' ? html`<button class="btn lv-main" onClick=${finish}><${Icon} n="flag" />Дарсро анҷом деҳ</button>`
          : html`<button class="btn p lv-main" onClick=${() => act(`/api/lessons/${l.id}/start`)} data-testid="start-lesson"><${Icon} n="play" />${l.status === 'finished' ? 'Дубора оғоз кун' : 'Дарсро оғоз кун'}</button>`}
      </div>
    </header>
    ${l.status === 'planned' && html`<div class="notice info lv-n">Дарс ҳанӯз оғоз нашудааст. Шогирдон қадамҳоро мебинанд, вақте шумо «Дарсро оғоз кун»-ро пахш кунед, дарс дар саҳифаи аввали онҳо ҳамчун «Дарс ҳозир меравад» пайдо мешавад.</div>`}
    <div class="lv">
      <dl class="lv-f">
        <div><dt>Оғоз</dt><dd class="tnum">${!l.started_at ? html`<span>${`ба нақша: ${fTime(l.scheduled_at)}`}</span>` : old ? `${fDate(l.started_at)}, ${fTime(l.started_at)}` : html`${fTime(l.started_at)} <small>${`${since(l.started_at)} гузашт`}</small>`}</dd></div>
        <div><dt>Шогирдон</dt><dd class="tnum">${students.length}</dd></div>
        <div class=${help.length ? 'hot' : ''}><dt>Дархости ёрӣ</dt><dd class="tnum" data-testid="help-count">${help.length}</dd></div>
      </dl>
      <div class="lv-b">${!students.length ? html`<${Empty} title="Дар гурӯҳ ҳанӯз шогирд нест" icon="groups"><a class="btn p" href=${'#/g/' + group.id + '?tab=students'}>Шогирдонро илова кунед</a><//>` : html`
        <${Board} students=${students} steps=${st} cols=${cols} helpBy=${helpBy} onPick=${setCell} />
        <div class="legend"><span class="v v-ok"><${Icon} n="check" s=${16} />Ҳал шуд</span><span class="v v-bad"><${Icon} n="x" s=${16} />Нодуруст</span><span class="v v-warn"><${Icon} n="alert" s=${16} />Хатои компилятсия</span><span class="v v-info"><${Icon} n="clock" s=${16} />Дар санҷиш</span></div>
        <p class="hint">Бо пахш ба хона кӯшиши охир, натиҷа, вақт ва код кушода мешавад. Ҷадвал худкор нав мешавад.</p>`}</div>
      <section class=${'lv-s lv-help' + (help.length ? '' : ' none')}><h2>Навбати ёрӣ</h2>
        ${!help.length ? html`<p class="muted small">Дархост нест.</p>` : html`<ul class="lv-q">${help.map(h => html`<li key=${h.id}>
          <div><b>${h.name}</b> <small class="muted"><span class="tnum">${fTime(h.created_at)}</span>${h.status === 'taken' ? html` · <span>гирифта шуд</span>` : ''}</small></div>
          <p>«${h.question}»</p>
          <div class="lv-qb">${h.status === 'open' && html`<button class="btn sm p" onClick=${async () => { if (await act(`/api/help/${h.id}/take`)) setCell(helpCell(h)); }}>Гир</button>`}
            ${h.submission_id && html`<button class="btn sm" onClick=${() => setCell(helpCell(h))}>Кӯшишро бин</button>`}
            <button class="btn sm" onClick=${() => act(`/api/help/${h.id}/done`)}>Анҷом ёфт</button></div></li>`)}</ul>`}</section>
      <div class="lv-x"><section class="lv-s"><h2>Хулоса аз тестҳо</h2>
        ${!summary.tags.length && !summary.compileErrors.count ? html`<p class="muted small">Ҳоло ҳеҷ кас дар тестҳо намеафтад ё кӯшиш нест.</p>` : html`<ul class="lv-l">
          ${summary.tags.map(x => html`<li><button class="num" onClick=${() => setDrill({ ids: x.subIds, title: `Тамға «${x.tag}»: кӯшишҳои охирин` })}>${`${x.count} шогирд`}</button> <span>ҳоло аз тестҳои бахши «${x.tag}» нагузаштаанд.</span><small>${x.problems.join(', ')}</small></li>`)}
          ${summary.compileErrors.count > 0 && html`<li><button class="num" onClick=${() => setDrill({ ids: summary.compileErrors.subIds, title: 'Хатои компилятсия' })}>${`${summary.compileErrors.count} шогирд`}</button> <span>хатои компилятсия доранд.</span></li>`}</ul>
        <p class="hint">Ҳар шогирд як бор ҳисоб мешавад; пас аз ҳал аз рӯйхат мебарояд.</p>`}</section>
      ${quiz.length > 0 && html`<section class="lv-s"><h2>Ҷавобҳо</h2><ul class="lv-l">${quiz.map(s => { const cs = Object.values(colOf(s.id)); return html`<li class="lv-v"><div>${s.title}<small>${`${cs.length}/${students.length} ҷавоб · ${cs.filter(c => c.correct === 1).length} дуруст`}</small></div><button class="btn sm" onClick=${() => setProj({ kind: 'votes', step_id: s.id })}>Ба проектор</button></li>`; })}</ul></section>`}</div>
    </div>
    ${cell && html`<${CellDrawer} cell=${cell} lessonId=${l.id} onClose=${() => setCell(null)} onProject=${b => setProj(b)} />`}
    ${drill && html`<${AttemptsModal} title=${drill.title} ids=${drill.ids} onClose=${() => setDrill(null)} />`}
    ${steps && html`<${StepsDrawer} l=${l} steps=${st} onClose=${() => setSteps(false)} reload=${reload} />`}
    ${proj && html`<${ProjectorControl} l=${l} steps=${st} init=${proj} onClose=${() => setProj(null)} />`}
  </div>`;
}

// ───── Кӯшишҳои як шогирд: натиҷа, код, шарҳ ба сатр ─────
function CellDrawer({ cell, lessonId, onClose, onProject }) {
  const { student, step } = cell;
  const pid = cell.problemId || step?.problem?.id;
  const [subs, setSubs] = useState(null);
  const [selId, setSelId] = useState(cell.submissionId || null);
  const [line, setLine] = useState(null); const [text, setText] = useState('');
  const [range, setRange] = useState(null);
  const [votes, setVotes] = useState(null);
  const load = () => pid ? api(`/api/submissions?user_id=${student.id}&problem_id=${pid}`).then(setSubs).catch(e => toast(e.message, BAD)) : null;
  useEffect(() => { if (pid) load(); else if (step) api(`/api/lessons/${lessonId}/votes/${step.id}`).then(setVotes); }, [pid]);
  useEvents(ev => { if (ev.type === 'activity' && ev.user_id === student.id) load(); }, [pid]);
  const sel = subs?.find(s => s.id === selId) || subs?.[0];
  const comment = async e => {
    e.preventDefault();
    try { await api(`/api/submissions/${sel.id}/comments`, { method: 'POST', body: { line, text } }); setText(''); setLine(null); toast(`Шарҳ ба сатри ${line}-и кӯшиши №${sel.number} гузошта шуд.`, { tone: 'ok' }); load(); }
    catch (x) { toast(x.message, BAD); }
  };
  const pick = n => { if (range && range[0] === range[1] && n > range[0]) setRange([range[0], n]); else setRange([n, n]); setLine(n); };
  const vote = votes?.responses.find(x => x.name === student.name);
  return html`<${Drawer} label="Кӯшиши шогирд" title=${student.name} onClose=${onClose}
    kicker=${html`<span>${step?.title || 'Кӯшиш'}</span>${step?.problem ? html`<span>${step.problem.title}</span>` : ''}`}>
    ${!pid && votes && (vote ? html`<p class="lead">Ҷавоб: <b class="mono">${step.kind === 'quiz' ? votes.options[Number(vote.answer)]?.label : vote.answer}</b></p><p><span class=${'v ' + (vote.correct ? 'v-ok' : 'v-bad')}><${Icon} n=${vote.correct ? 'check' : 'x'} s=${16} /><span>${vote.correct ? 'дуруст' : 'нодуруст'}</span></span></p>` : html`<p class="muted">Ҳанӯз ҷавоб надодааст.</p>`)}
    ${pid && !subs && html`<${Loading} inline />`}
    ${subs && !subs.length && html`<p class="muted">Ҳанӯз кӯшиш нафиристодааст.</p>`}
    ${sel && html`<div class="col cd">
      <div class="filters" role="group" aria-label="Кӯшишҳо">${subs.map(s => { const [, tone, icon] = VERDICT[s.grading?.verdict || s.status] || []; return html`<button class=${'fbtn' + (s.id === sel.id ? ' on' : '')} aria-pressed=${s.id === sel.id ? 'true' : 'false'} onClick=${() => { setSelId(s.id); setRange(null); setLine(null); }} key=${s.id}>${icon ? html`<${Icon} n=${icon} s=${16} cls=${tone} />` : ''}${`№${s.number}`}</button>`; })}</div>
      <${SubmissionResult} s=${sel} />
      <div class="cd-h"><h3>${`Коди кӯшиши №${sel.number}`}</h3>
        ${range && html`<button class="btn sm" onClick=${() => onProject({ kind: 'code', submission_id: sel.id, from: range[0], to: range[1] })}><${Icon} n="projector" s=${16} />${range[0] === range[1] ? `Сатри ${range[0]} ба проектор` : `Сатрҳои ${range[0]}–${range[1]} ба проектор`}</button>`}
        <p class="hint">Рақами сатрро пахш кунед, то шарҳ гузоред (барои проектор — сатри аввал ва охирро пахш кунед).</p></div>
      <${CodeView} code=${sel.code} comments=${sel.comments} onLine=${pick} selected=${range} />
      ${line && html`<form class="cd-f" onSubmit=${comment} key=${line}>
        <label class="f">${`Шарҳ ба сатри ${line} (кӯшиши №${sel.number})`}<textarea class="i" rows="2" value=${text} onInput=${e => setText(e.target.value)} placeholder="Масалан: Ин шарт ҳолати a == b-ро намегирад." autofocus /></label>
        <div class="ask-b"><button type="button" class="btn ghost" onClick=${() => setLine(null)}>Бекор кун</button><button class="btn p" disabled=${!text.trim()}>Шарҳ гузор</button></div>
      </form>`}
    </div>`}
  <//>`;
}

function StepsDrawer({ l, steps, onClose, reload }) {
  const send = async f => { try { await f(); } catch (e) { toast(e.message, BAD); } reload(true); };
  const move = (i, d) => { const ids = steps.map(s => s.id), j = i + d; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; send(() => api(`/api/lessons/${l.id}`, { method: 'PATCH', body: { order: ids } })); };
  const skip = s => send(() => api(`/api/steps/${s.id}/skip`, { method: 'POST', body: { skipped: !s.skipped } }));
  return html`<${Drawer} title="Қадамҳои дарс" onClose=${onClose}>
    <p class="muted">Тартибро иваз кунед ё қадамро гузаронед. Шогирдон тағйирро фавран мебинанд; натиҷаҳои сабтшуда нигоҳ дошта мешаванд.</p>
    <ol class="rows stl">${steps.map((s, i) => html`<li class=${'rw' + (s.skipped ? ' off' : '')} key=${s.id}><span class="ls-n tnum">${i + 1}</span>
      <div class="grow"><span class="t1">${s.problem?.title || s.title}</span><span class="t2"><span>${s.problem ? s.title : KIND[s.kind]}</span>${s.skipped ? html` · <span>гузаронида шуд</span>` : ''}</span></div>
      <button class="tool" onClick=${() => move(i, -1)} disabled=${i === 0} aria-label="Боло" title="Боло"><${Icon} n="up" /></button>
      <button class="tool" onClick=${() => move(i, 1)} disabled=${i === steps.length - 1} aria-label="Поён" title="Поён"><${Icon} n="down" /></button>
      <button class="btn sm" onClick=${() => skip(s)}>${s.skipped ? 'Баргардон' : 'Гузарон'}</button></li>`)}</ol>
  <//>`;
}

// ───── Идоракунии проектор бо пешнамоиш ─────
function ProjectorControl({ l, steps, init, onClose }) {
  const probs = steps.filter(s => s.problem);
  const [b, setB] = useState(init.kind ? init : probs.length ? { kind: 'example', problem_id: probs[0].problem.id, index: 0 } : { kind: 'clear' });
  const voteSteps = steps.filter(s => s.kind !== 'problem');
  const [pv, setPv] = useState(null); const [err, setErr] = useState(null);
  const [exCount, setExCount] = useState(3);
  useEffect(() => { if (b.kind === 'example' && b.problem_id) api(`/api/problems/${b.problem_id}`).then(p => setExCount((p.published || p.public)?.examples?.length || 1)).catch(() => {}); }, [b.problem_id, b.kind]);
  useEffect(() => { setErr(null); api(`/api/lessons/${l.id}/projector/preview`, { method: 'POST', body: b }).then(setPv).catch(e => { setPv(null); setErr(e.message); }); }, [JSON.stringify(b)]);
  const show = async () => { try { await api(`/api/lessons/${l.id}/projector`, { method: 'POST', body: b }); toast('Ба экрани проектор бароварда шуд.', { tone: 'ok' }); } catch (e) { toast(e.message, BAD); } };
  const openScreen = () => window.open(`#/projector/${l.id}`, 'ilmspace-projector', 'width=1280,height=800');
  return html`<${Modal} title="Ҳолати проектор" onClose=${onClose} wide cls="pjc">
    <div class="pjc-g">
      <div class="form">
        <label class="f">Чӣ нишон диҳем?<select class="i" value=${b.kind} onChange=${e => setB({ kind: e.target.value, problem_id: probs[0]?.problem.id, index: 0, step_id: steps.find(s => s.kind !== 'problem')?.id })}>
          <option value="example" disabled=${!probs.length}>Мисоли кушодаи масъала</option><option value="votes" disabled=${!voteSteps.length}>${voteSteps.length ? 'Натиҷаи умумии овоздиҳӣ' : 'Овоздиҳӣ (дар ин дарс савол нест)'}</option><option value="code" disabled=${b.kind !== 'code'}>Порчаи код (аз кӯшиш интихоб кунед)</option><option value="clear">Экрани холӣ</option></select></label>
        ${b.kind === 'example' && html`<label class="f">Масъала<select class="i" value=${b.problem_id} onChange=${e => setB({ ...b, problem_id: Number(e.target.value), index: 0 })}>${probs.map(s => html`<option value=${s.problem.id}>${s.problem.title}</option>`)}</select></label>
          <label class="f">Мисол<select class="i" value=${b.index} onChange=${e => setB({ ...b, index: Number(e.target.value) })}>${Array.from({ length: exCount }, (_, i) => html`<option value=${i}>${`Мисоли ${i + 1}`}</option>`)}</select></label>`}
        ${b.kind === 'votes' && html`<label class="f">Қадам<select class="i" value=${b.step_id} onChange=${e => setB({ ...b, step_id: Number(e.target.value) })}>${voteSteps.map(s => html`<option value=${s.id}>${s.title}</option>`)}</select></label>`}
        ${b.kind === 'code' && html`<p class="muted small"><span>${`Сатрҳои ${b.from}–${b.to}.`}</span> Номи шогирд нишон дода намешавад.</p>`}
      </div>
      <div class="pjc-p">${err ? html`<div class="notice warn">${err}</div>` : html`<${Preview} c=${pv} />`}
        <p class="hint"><${Icon} n="lock" s=${16} /> Дар проектор ҳеҷ гоҳ номи шогирд, баҳо, паёмҳои хусусӣ ва тестҳои пинҳонӣ нишон дода намешаванд.</p></div>
      <div class="pjc-b"><button class="btn p" onClick=${show} disabled=${!pv}><${Icon} n="projector" />Ба экран барор</button>
        <button class="btn" onClick=${openScreen}>Экрани проекторро кушо<${Icon} n="out" s=${16} /></button></div>
    </div>
  <//>`;
}
/** Пешнамоиш: айнан ҳамон экран (1280×720), ба андозаи равзана хурд карда шудааст */
function Preview({ c }) {
  const box = useRef(null); const [k, setK] = useState(0);
  useEffect(() => { const put = () => box.current && setK(box.current.clientWidth / 1280); put(); addEventListener('resize', put); return () => removeEventListener('resize', put); }, []);
  return html`<div class="proj-frame" ref=${box} role="group" aria-label="Пешнамоиш" style=${`--k:${k}`}><${ProjView} c=${c} /></div>`;
}

const Clock = () => { useTick(5000); return html`<time class="pj-clock tnum">${fTime(new Date(serverNow()).toISOString())}</time>`; };
const Mark = () => html`<div class="pj-logo" data-noi18n><${LogoMark} /><span>ILMSPACE</span> CodeLab</div>`;
/** Матни проектор: калонтарин андозае, ки пурра ба экран меғунҷад — аз охири синф хонда шавад. Сатри код намешиканад. */
const FIT = [3, 2.75, 2.5, 2.25, 2, 1.8, 1.5, 1.3, 1.1];
function useFit(c) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const long = c?.kind === 'code' ? Math.max(...c.code.split('\n').map(t => t.length)) + 4 : 0;
    const put = () => { const h = el.closest('.proj-frame') ? 720 : innerHeight; for (const f of FIT) { el.style.setProperty('--f', f); if (el.offsetHeight <= h && f * long * .81 <= 90) break; } };
    put(); document.fonts?.ready.then(put); addEventListener('resize', put); return () => removeEventListener('resize', put);
  }, [JSON.stringify(c)]);
  return ref;
}
/** Он чи дар проектор дида мешавад */
export function ProjView({ c }) {
  const fit = useFit(c);
  if (!c) return html`<div class="proj"><${Loading} inline /></div>`;
  if (c.kind === 'clear') return html`<div class="proj idle"><div class="pj-bg" aria-hidden="true"><${Photo} name="hero" eager /></div><${Mark} /><${Clock} /></div>`;
  if (c.kind === 'example') return html`<div class="proj" ref=${fit}><h1>${c.title}</h1><p class="pj-s">${c.statement}</p>
    <div class="pj-io"><div><span>Вуруд</span><pre>${c.example.input}</pre></div><div><span>Баромад</span><pre>${c.example.output}</pre></div></div>
    ${c.example.explain && html`<p class="pj-e">${c.example.explain}</p>`}<${Mark} /></div>`;
  if (c.kind === 'code') return html`<div class="proj" ref=${fit}><h1>${c.title}</h1><ol class="pj-code" start=${c.from}>${c.code.split('\n').map((t, i) => html`<li><span class="tnum">${c.from + i}</span><code>${t || ' '}</code></li>`)}</ol><${Mark} /></div>`;
  if (c.kind === 'votes') {
    const max = Math.max(1, ...c.options.map(o => o.count));
    return html`<div class="proj" ref=${fit}><h1>${c.question}</h1><p class="pj-n tnum">${`${c.total} ҷавоб`}</p>
      <ul class="pj-v">${c.options.map(o => html`<li class=${o.correct ? 'ok' : ''}><span class="mono">${o.label}${o.correct ? html`<${Icon} n="check" s=${32} label="Дуруст" />` : ''}</span><b class="tnum">${`${c.total ? Math.round((100 * o.count) / c.total) : 0}%`}</b><i style=${`--v:${(100 * o.count) / max}%`}></i></li>`)}</ul><${Mark} /></div>`;
  }
  return null;
}

export function ProjectorScreen({ id }) {
  const [{ data, error }, reload] = useLoad(() => api(`/api/lessons/${id}/projector`), [id]);
  useEvents(ev => { if (ev.type === 'projector' || ev.type === 'activity') reload(true); }, [id]);
  if (error) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  return html`<${ProjView} c=${data?.content} />`;
}
