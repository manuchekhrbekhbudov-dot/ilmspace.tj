// «Нақшаи курс»: ҳафта → рӯз → маҷмӯаҳо, саҳифаи маҷмӯа ва ҳифзи имтиҳон
import { html, useState, useEffect, useRef, api, useLoad, useEvents, Loading, ErrorBox, Empty, Modal, Drawer, ask, fTime, fDate, fWeekday, TOPIC, TOPIC_KEYS, toast, Countdown, serverNow, useTick } from './lib.js';
import { Workspace } from './workspace.js';
import { Icon, Meter, Num, Photo, weekPhoto, nb } from './ui.js';

const SET = { class: 'Синфӣ', home: 'Хонагӣ', extra: 'Иловагӣ' };
const SET_LONG = { class: 'Вазифаи синфӣ', home: 'Вазифаи хонагӣ', extra: 'Вазифаи иловагӣ' };
const EXAM = { class: 'Имтиҳон A', home: 'Имтиҳон B', extra: 'Имтиҳони мураккаб' };
const VNAME = { class: 'A', home: 'B', extra: 'Мураккаб' };
const setName = (kind, k, long) => kind === 'exam' ? EXAM[k] : (long ? SET_LONG : SET)[k];
// Хол: ҳар масъала 10 хол; фоиз = ҳалшуда / ҳама
export const pct = (solved, total) => (total ? Math.round((100 * solved) / total) : 0);
// Ҳолати вақти имтиҳон: none | before | during | after
export const examPhase = x => !x?.exam_start ? 'none' : serverNow() < Date.parse(x.exam_start) ? 'before' : x.exam_end && serverNow() >= Date.parse(x.exam_end) ? 'after' : 'during';
export const examRange = x => x?.exam_start ? `${fTime(x.exam_start)} – ${fTime(x.exam_end)}` : '';
const dushHM = iso => new Date(Date.parse(iso) + 5 * 3600000).toISOString().slice(11, 16);
const addHM = (hm, min) => { const [h, m] = hm.split(':').map(Number); const t = Math.min(23 * 60 + 59, h * 60 + m + min); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

// Интихоби соат ва дақиқа (24-соата, ҳарфҳои калон)
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINS = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));
function HMPick({ label, v, set }) {
  const [h, m] = v.split(':');
  const mins = MINS.includes(m) ? MINS : [...MINS, m].sort();
  return html`<div class="f"><span>${label}</span><div class="hmpick">
    <select class="i" aria-label=${label + ': соат'} value=${h} onChange=${e => set(`${e.target.value}:${m}`)}>${HOURS.map(x => html`<option value=${x}>${x}</option>`)}</select>
    <b>:</b>
    <select class="i" aria-label=${label + ': дақиқа'} value=${m} onChange=${e => set(`${h}:${e.target.value}`)}>${mins.map(x => html`<option value=${x}>${x}</option>`)}</select></div></div>`;
}
/** Устод: вақти оғоз ва анҷоми имтиҳон */
function ExamTime({ d, onChanged }) {
  useTick(1000);
  const def = d.exam_start ? dushHM(d.exam_start) : dushHM(d.scheduled_at);
  const [start, setStart] = useState(def);
  const [end, setEnd] = useState(d.exam_end ? dushHM(d.exam_end) : addHM(def, 120));
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(!d.exam_start);
  useEffect(() => { setEdit(!d.exam_start); if (d.exam_start) { setStart(dushHM(d.exam_start)); setEnd(dushHM(d.exam_end)); } }, [d.exam_start, d.exam_end]);
  const save = async () => { setBusy(true); try { await api(`/api/lessons/${d.id}/exam-time`, { method: 'PUT', body: { start, end } }); toast(`Вақти имтиҳон: ${start} – ${end}`, { tone: 'ok' }); onChanged(); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); } };
  const clear = async () => { if (!await ask({ title: 'Вақти имтиҳонро тоза кунем?', text: 'Он гоҳ имтиҳонро бо тугмаи «Рӯзро кушо» дастӣ мекушоед.', ok: 'Тоза кун' })) return; setBusy(true); try { await api(`/api/lessons/${d.id}/exam-time`, { method: 'PUT', body: { clear: true } }); toast('Вақти имтиҳон тоза шуд.'); onChanged(); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); } };
  const ph = examPhase(d);
  const mins = (() => { const [a, b] = [start, end].map(x => x.split(':').map(Number)); return (b[0] * 60 + b[1]) - (a[0] * 60 + a[1]); })();
  return html`<section class=${'examtime ph-' + ph}>
    <h3>Вақти имтиҳон</h3><p class="small muted">Дар вақти оғоз имтиҳон худкор кушода мешавад, дар вақти анҷом худкор баста мешавад. Шогирдон таймерро мебинанд.</p>
    ${d.exam_start && !edit ? html`
      <div class="et-now">
        <div class="et-range tnum">${dushHM(d.exam_start)} – ${dushHM(d.exam_end)}</div>
        ${ph === 'before' && html`<${Countdown} to=${d.exam_start} label="То оғози имтиҳон" size="mid" onEnd=${onChanged} />`}
        ${ph === 'during' && html`<${Countdown} to=${d.exam_end} label="Имтиҳон меравад — то анҷом" size="mid" onEnd=${onChanged} />`}
        ${ph === 'after' && html`<span class="v v-ok"><${Icon} n="check" />Вақти имтиҳон тамом шуд</span>`}
      </div>
      <div class="row"><button class="btn sm" onClick=${() => setEdit(true)}><${Icon} n="edit" s=${16} />Вақтро иваз кун</button><button class="btn sm ghost" disabled=${busy} onClick=${clear}>Тоза кун</button></div>`
    : html`<div class="et-form">
        <${HMPick} label="Оғоз" v=${start} set=${setStart} />
        <${HMPick} label="Анҷом" v=${end} set=${setEnd} />
        <div class=${'et-len small' + (mins > 0 ? '' : ' err')}>${mins > 0 ? `${Math.floor(mins / 60) ? Math.floor(mins / 60) + ' соат ' : ''}${mins % 60 ? (mins % 60) + ' дақ.' : ''}` : 'анҷом бояд баъд аз оғоз бошад'}</div>
      </div>
      <div class="filters">${[60, 90, 120, 180].map(m => html`<button class=${'fbtn' + (mins === m ? ' on' : '')} onClick=${() => setEnd(addHM(start, m))}>${m / 60 >= 1 && m % 60 === 0 ? m / 60 + ' соат' : m === 90 ? '1,5 соат' : m + ' дақ.'}</button>`)}</div>
      <div class="row"><button class="btn p" disabled=${busy || mins <= 0} onClick=${save}>Захира кун</button>${d.exam_start && html`<button class="btn ghost" onClick=${() => setEdit(false)}>Бекор</button>`}</div>`}
  </section>`;
}

/** Шогирд: интизории оғози имтиҳон */
function ExamWait({ info, onStart }) {
  return html`<div class="page examwait">
    <div class="kicker">Имтиҳон</div>
    ${info.title && html`<h1>${info.title}</h1>`}
    <${Countdown} to=${info.exam_start} label="То оғози имтиҳон монд" onEnd=${onStart} />
    <p class="lead">Имтиҳон соати <b>${fTime(info.exam_start)}</b> оғоз мешавад ва соати <b>${fTime(info.exam_end)}</b> тамом мешавад.</p>
    <p class="muted">Ин саҳифаро пӯшед ҳам мешавад. Дар вақти оғоз тугмаи «Ба имтиҳон ворид шав» худкор пайдо мешавад.</p>
    <a class="btn lg" href="#/course"><${Icon} n="left" />Ба нақшаи курс</a>
  </div>`;
}
const MiniWait = ({ a, b, onEnd }) => html`<div class="et-mini"><p>Имтиҳон соати <b>${fTime(a)}</b> оғоз мешавад ва соати <b>${fTime(b)}</b> тамом мешавад.</p><${Countdown} to=${a} label="То оғози имтиҳон монд" size="mid" onEnd=${onEnd} /></div>`;
const tone = p => (p >= 80 ? 'ok' : p >= 50 ? 'warn' : 'bad');
/** Натиҷа: фоизи калон, хол ва хати ранга */
export function Score({ solved, total }) {
  const p = pct(solved, total);
  return html`<div class="score" role="img" aria-label=${`${p} фоиз, ${solved * 10} аз ${total * 10} хол`}>
    <div class="score-n"><${Num} v=${p} /><small>%</small></div><div class="score-t tnum">${`${solved * 10} / ${total * 10} хол`}</div><span class=${'bar ' + tone(p)}><i style=${`--v:${p}%`}></i></span></div>`;
}
const STATE = {
  live: ['Дарс меравад', 'v-info', 'live'], today: ['Имрӯз', 'v-info', 'clock'], done: ['Иҷро шуд', 'v-ok', 'check'],
  progress: ['Дар ҷараён', 'v-none', 'mid'], planned: ['Кушода', 'v-none', 'unlock'], locked: ['Пӯшида', 'v-none', 'lock'], closed: ['Пӯшида', 'v-none', 'lock'],
};
/** Як маҷмӯаи рӯз: шогирд — чанд масъала ҳал шуд; устод — чанд шогирд пурра ҳал кард */
function SetMeter({ k, s, role, kind }) {
  if (!s.total) return null;
  const st = role === 'student';
  return html`<span class="smt"><span class="smt-n">${kind === 'exam' ? VNAME[k] : SET[k]}</span>
    <${Meter} done=${st ? s.solved : s.complete} total=${st ? s.total : s.students} label=${setName(kind, k)} /><span class="smt-c tnum">${st ? `${s.solved}/${s.total}` : `${s.complete}/${s.students}`}</span></span>`;
}

export function CourseMap({ gid, embedded, openDay }) {
  const [{ data, loading, error }, reload] = useLoad(() => api(gid ? `/api/groups/${gid}/course` : '/api/course'), [gid]);
  const [open, setOpen] = useState(null);
  const [wopen, setWopen] = useState({});
  useEffect(() => { if (openDay && data) { const d = data.weeks.flatMap(w => w.days).find(x => x.id === openDay); if (d) setOpen(d); } }, [openDay, !!data]);
  useEvents(ev => { if (['lesson', 'submission', 'activity', 'exam'].includes(ev.type)) reload(true); }, [gid]);
  if (loading) return html`<${Loading} />`;
  if (error && !data) return html`<div class=${embedded ? '' : 'page'}><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const { group, weeks, role } = data;
  const all = weeks.flatMap(w => w.days);
  const live = all.find(d => d.state === 'live');
  const todayD = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
  const curWeek = (all.find(d => d.state === 'live') || all.find(d => d.scheduled_at && new Date(Date.parse(d.scheduled_at) + 5 * 3600000).toISOString().slice(0, 10) >= todayD) || all.at(-1))?.week || 1;
  const openCount = all.filter(d => d.opened).length;
  return html`<div class=${embedded ? 'course' : 'page course'}>
    ${embedded ? '' : html`<header class="ph"><div><div class=${'kicker' + (live ? ' live' : '')}><span>C++</span><span>${live ? 'Дарс меравад' : `${openCount} аз ${all.length} рӯз кушода`}</span></div><h1>${nb(group.name)}</h1></div>
      <div class="c-time"><span class="muted small">Вақти дарс</span><b class="tnum">${group.lesson_time}</b><span class="muted small">(Душанбе)</span></div></header>`}
    ${role === 'teacher' && html`<p class="muted c-note">Рӯзҳо барои шогирдон пӯшидаанд, то шумо онҳоро кушоед: рӯзро пахш кунед → «Рӯзро кушо». Оғози «Дарси зинда» ҳам рӯзро мекушояд.</p>`}
    ${role === 'student' && !openCount && html`<div class="notice info">Ҳанӯз ягон рӯз кушода нашудааст. Устод рӯзи дарсро мекушояд — он гоҳ масъалаҳо дар ин ҷо пайдо мешаванд.</div>`}
    ${weeks.map(w => { const isCur = w.week === curWeek; const shown = wopen[w.week] ?? isCur; const opened = w.days.filter(d => d.opened).length; return html`<section class=${'wsec' + (shown ? ' open' : '')} key=${w.week}>
      <button type="button" class="weekhead" aria-expanded=${shown ? 'true' : 'false'} onClick=${() => setWopen({ ...wopen, [w.week]: !shown })}>
        <span class="wk-t">${`Ҳафтаи ${w.week}`}</span><span class="wk-d">${isCur ? html`<span class="acc">ҳафтаи ҳозира</span>` : ''}<span class="tnum">${fDate(w.days[0].scheduled_at)} – ${fDate(w.days.at(-1).scheduled_at)}</span><span>${`${opened} аз ${w.days.length} рӯз кушода`}</span></span><${Icon} n="open" s=${24} cls="wcaret" /></button>
      ${shown && html`<div class="wk-body"><div class="shot wk-p" aria-hidden="true"><${Photo} name=${weekPhoto(w.week) + 'P'} phone=${weekPhoto(w.week)} at=${1180} sizes="450px" /></div>
        <div class="days">${w.days.map(d => { const S = STATE[d.my?.finished ? 'done' : d.state], ex = d.kind === 'exam'; const sv = d.sets.class.solved + d.sets.home.solved + d.sets.extra.solved, tt = d.sets.class.total + d.sets.home.total + d.sets.extra.total;
          return html`<button type="button" class=${'daycard' + (d.state === 'live' || d.state === 'today' ? ' hot' : '') + (d.locked ? ' locked' : '')} onClick=${() => setOpen(d)} aria-label=${`Ҳафтаи ${w.week}, ${ex ? 'имтиҳон' : 'рӯзи ' + d.day}`}>
          <span class="d-n">${ex ? html`<${Icon} n="shield" s=${24} />` : d.day}</span>
          <span class="d-t"><b>${d.title}</b><small>${fWeekday(d.scheduled_at)}, ${fDate(d.scheduled_at)}${ex && d.exam_start ? ` · ${examRange(d)}` : ''}</small>
            ${d.exam?.blocked > 0 || d.exam?.warned > 0 ? html`<span class="d-x">${d.exam.blocked > 0 ? html`<span class="v v-bad small"><${Icon} n="ban" s=${16} />${`${d.exam.blocked} блок`}</span>` : ''}${d.exam.warned > 0 ? html`<span class="v v-warn small"><${Icon} n="alert" s=${16} />${`${d.exam.warned} вайронкунӣ`}</span>` : ''}</span>` : ''}</span>
          <span class=${ex ? 'd-m ex' : 'd-m'}>${role === 'student' && ex && d.my?.finished && tt ? html`<span class="d-r tnum" title=${`Натиҷаи имтиҳон: ${sv * 10} / ${tt * 10} хол`}>${`Натиҷа: ${pct(sv, tt)}%`}</span>` : !d.locked || role === 'teacher' ? ['class', 'home', 'extra'].map(k => html`<${SetMeter} k=${k} s=${d.sets[k]} role=${role} kind=${d.kind} />`) : ''}</span>
          <span class=${'d-s v small ' + S[1]}><${Icon} n=${S[2]} s=${16} /><span>${S[0]}</span></span>
          <${Icon} n="right" cls="go" />
        </button>`; })}</div></div>`}
    </section>`; })}
    ${open && html`<${DayPanel} d=${all.find(x => x.id === open.id) || open} role=${role} group=${group} onClose=${() => setOpen(null)} onChanged=${() => reload(true)} />`}
  </div>`;
}

function DayPanel({ d, role, group, onClose, onChanged }) {
  const [{ data, loading, error }, reload] = useLoad(() => d.locked ? Promise.resolve(null) : api(`/api/lessons/${d.id}/sets`), [d.id, d.locked]);
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const replan = async () => {
    if (!await ask({ title: 'Масъалаҳои ин рӯзро аз нақшаи курс аз нав гузорем?', text: 'Масалан, агар «Дарси омода» ба ин рӯз гузошта шуда бошад.', ok: 'Аз нав гузор' })) return;
    try { await api(`/api/lessons/${d.id}/replan`, { method: 'POST' }); toast('Рӯз аз нақшаи курс аз нав пур шуд.', { tone: 'ok' }); onChanged(); reload(true); } catch (e) { toast(e.message, { tone: 'bad' }); }
  };
  const toggleOpen = async () => { setBusy(true); try { await api(`/api/lessons/${d.id}/open`, { method: 'POST', body: { opened: !d.opened } }); toast(d.opened ? 'Рӯз пӯшида шуд.' : 'Рӯз кушода шуд — шогирдон масъалаҳоро мебинанд.', { icon: d.opened ? 'lock' : 'unlock' }); onChanged(); reload(true); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); } };
  return html`<${Drawer} label="Маҷмӯаҳои рӯз" onClose=${onClose} kicker=${html`${group ? html`<span>${group.name}</span>` : ''}<span>${d.kind === 'exam' ? `Ҳафтаи ${d.week} · Имтиҳон` : `Ҳафтаи ${d.week} · Рӯзи ${d.day}`}</span><span>${fWeekday(d.scheduled_at)}, ${fDate(d.scheduled_at)}, ${fTime(d.scheduled_at)}</span>`} title=${d.title}>
    ${role === 'teacher' && html`<div class=${'opencard' + (d.opened ? ' on' : '')}>
      <${Icon} n=${d.opened ? 'unlock' : d.kind === 'exam' && d.exam_start ? 'clock' : 'lock'} s=${24} />
      <div><b>${d.opened ? 'Рӯз барои шогирдон кушода аст' : d.kind === 'exam' && d.exam_start ? `Имтиҳон соати ${fTime(d.exam_start)} худкор кушода мешавад` : 'Рӯз барои шогирдон пӯшида аст'}</b><p class="small muted">${d.opened ? 'Шогирдони ҳамин гурӯҳ масъалаҳоро мебинанд ва ҳал мекунанд.' : d.kind === 'exam' && d.exam_start ? 'Ягон тугма пахш кардан лозим нест. Пеш аз оғоз шогирдон таймерро мебинанд.' : 'Шогирдони ҳамин гурӯҳ ба ин рӯз даромада наметавонанд.'}</p></div>
      <button class=${'btn ' + (d.opened ? '' : 'p')} disabled=${busy} onClick=${toggleOpen}>${d.opened ? 'Рӯзро пӯш' : 'Рӯзро кушо'}</button></div>`}
    ${role === 'teacher' && d.kind === 'exam' && html`<${ExamTime} d=${d} onChanged=${onChanged} />`}
    ${d.locked && d.kind === 'exam' && d.exam_start && examPhase(d) === 'before' ? html`<${MiniWait} a=${d.exam_start} b=${d.exam_end} onEnd=${onChanged} />`
    : d.locked ? html`<div class="notice"><${Icon} n="lock" /> Ин рӯз ҳанӯз пӯшида аст. Устод онро мекушояд.</div>`
      : loading ? html`<${Loading} inline />` : error?.data?.notStarted ? html`<${MiniWait} a=${error.data.exam_start} b=${error.data.exam_end} onEnd=${() => reload()} />`
      : error ? html`<${ErrorBox} error=${error} retry=${reload} />` : html`<div class="dp-b">
      ${role === 'teacher' && html`<div class="dp-act">
        ${d.state === 'live' ? html`<a class="btn p lg" href=${'#/live/' + d.id}><${Icon} n="live" />Ба дарси зинда</a>` : html`<button class="btn p lg" onClick=${async () => { try { await api(`/api/lessons/${d.id}/start`, { method: 'POST' }); location.hash = '#/live/' + d.id; } catch (e) { toast(e.message, { tone: 'bad' }); } }}><${Icon} n="play" />Дарсро оғоз кун</button>`}
        <a class="btn lg" href=${'#/report/' + d.id}><${Icon} n="chart" />Ҳисобот</a></div>
        <details class="moreopts"><summary>Бештар (иваз кардани масъалаҳо)</summary><div class="row">
          <button class="btn sm" onClick=${() => setEdit(true)}>Маҷмӯаҳоро таҳрир кун</button>
          ${d.state !== 'live' && html`<button class="btn sm" title="Масъалаҳои ин рӯзро аз нақшаи курс аз нав мегузорад" onClick=${replan}><${Icon} n="reset" s=${16} />Аз нақшаи курс</button>`}</div></details>`}
      ${role === 'student' && data.exam?.finished && (() => { const all = ['class', 'home', 'extra'].flatMap(k => data.sets[k]); const sv = all.filter(p => p.solved).length;
        return all.length ? html`<div class="dayscore"><span class="muted">Натиҷаи имтиҳон:</span><${Score} solved=${sv} total=${all.length} /><p class="small muted">Ҳал шуд ${sv} аз ${all.length} масъала · ҳар масъала 10 хол</p></div>` : ''; })()}
      ${data.exam && !data.exam.finished && html`<div class="notice warn"><b>Имтиҳон.</b> Нусхабардорӣ (copy/paste) ва рафтан ба равзанаи дигар манъ аст. Пас аз 3 вайронкунӣ шумо блок мешавед. Ҳозир: ${data.exam.count}/3.</div>`}
      <div class="rows">${['class', 'home', 'extra'].map(k => { const ps = data.sets[k]; if (!ps.length) return null; const sv = ps.filter(p => p.solved).length;
        return html`<a class="rw setcard" href=${`#/set/${d.id}/${k}`}><span class="grow"><span class="t1">${setName(d.kind, k, true)}</span><span class="t2">${`${ps.length} масъала`}</span></span>
          ${role === 'student' && html`<${Meter} done=${sv} total=${ps.length} /><span class="tnum">${sv}/${ps.length}</span>`}<${Icon} n="right" cls="go" /></a>`; })}</div>
      ${role === 'teacher' && d.kind === 'exam' && html`<${ExamMonitor} lid=${d.id} d=${d} />`}
    </div>`}
    ${edit && html`<${SetEditor} d=${d} sets=${data.sets} onClose=${() => setEdit(false)} onSaved=${() => { setEdit(false); reload(true); onChanged(); }} />`}
  <//>`;
}

// Устод: вайронкуниҳои имтиҳон ва бардоштани блок
// Намудҳои вайронкунӣ: [барои устод, барои шогирд]
export const VIOL = {
  copy: ['нусха кард (copy)', 'Нусха кардан (copy) дар имтиҳон манъ аст.'],
  cut: ['бурид (cut)', 'Буридани матн (cut) дар имтиҳон манъ аст.'],
  paste: ['гузошт (paste)', 'Гузоштани матн (paste) дар имтиҳон манъ аст.'],
  drop: ['матн кашида овард', 'Кашида овардани матн дар имтиҳон манъ аст.'],
  leave: ['ба равзанаи дигар рафт', 'Рафтан ба равзана, ҷадвалча ё барномаи дигар манъ аст.'],
  back: ['аз имтиҳон баромад', 'Баромадан аз саҳифаи имтиҳон (тугмаи «Ақиб») манъ аст.'],
  fullscreen: ['аз экрани пурра баромад', 'Баромадан аз экрани пурра (Esc) манъ аст.'],
  key: ['тугмаи Windows', 'Пахш кардани тугмаи Windows манъ аст.'],
  print: ['скриншот', 'Скриншот (PrintScreen) манъ аст.'],
};

/** Сабаби огоҳӣ ё блок: кадом амал ва кай */
export function ExamReasons({ reasons }) {
  if (!reasons?.length) return null;
  return html`<ol class="exreasons">${reasons.map(r => html`<li><span class="exr-t tnum">${fTime(r.created_at)}</span><span>${VIOL[r.type]?.[0] || r.type}</span></li>`)}</ol>`;
}

function ExamMonitor({ lid, d }) {
  const [{ data }, reload] = useLoad(() => api(`/api/lessons/${lid}/exam`), [lid]);
  useEvents(ev => { if (ev.type === 'exam' && Number(ev.lesson_id) === Number(lid)) reload(true); }, [lid]);
  if (!data) return null;
  const unblock = async (uid, what) => { try { await api(`/api/lessons/${lid}/unblock`, { method: 'POST', body: { user_id: uid } }); toast(what, { tone: 'ok' }); reload(true); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const inExam = data.filter(r => r.accepted_at).length, blocked = data.filter(r => r.blocked).length;
  const st = r => r.blocked ? ['Блок', 'v-bad', 'ban'] : r.finished_at ? ['Тамом кард', 'v-ok', 'check'] : r.count ? [`${r.count}/3`, 'v-warn', 'alert'] : r.accepted_at ? ['Дар имтиҳон', 'v-info', 'live'] : ['Ворид нашудааст', 'v-none', 'circle'];
  const ph = examPhase(d);
  return html`<section class="exammon"><div class="em-h"><h3>Назорати имтиҳон</h3>
    ${ph === 'during' && html`<${Countdown} to=${d.exam_end} size="pill" />`}${ph === 'after' && html`<span class="v v-none small"><${Icon} n="clock" s=${16} />тамом шуд</span>`}</div>
    <p class="small muted">Ворид шуданд: <b>${inExam}</b> аз ${data.length} · Блок: <b>${blocked}</b></p>
    ${!data.length ? html`<p class="muted small">Дар гурӯҳ шогирд нест.</p>` : data.map(r => { const [t, c, ic] = st(r); return html`<div class="emrow">
      <b class="emname">${r.user.name}${r.variant ? html`<span class="emvar">${VNAME[r.variant]}</span>` : ''}</b><span class="emscore tnum" title=${`Ҳал шуд ${r.solved} аз ${r.total}`}>${`${r.points}/${r.max} хол`} · ${r.percent}%</span><span class=${'v small ' + c}><${Icon} n=${ic} s=${16} />${t}</span>
      ${r.reasons?.length ? html`<div class="emwhy"><span class="small muted">Сабаб:</span><${ExamReasons} reasons=${r.reasons} /></div>` : ''}
      ${r.blocked ? html`<button class="btn sm p" onClick=${() => unblock(r.user.id, 'Блок бардошта шуд — шогирд боз ворид мешавад.')}>Блокро бардор</button>`
        : r.finished_at ? html`<button class="btn sm" onClick=${() => unblock(r.user.id, 'Имтиҳон барои шогирд боз кушода шуд.')}>Боз кушо</button>` : ''}
    </div>`; })}
  </section>`;
}

/** Рӯйхати дароз аз масъалаи аввали интихобшуда кушода мешавад */
const toChosen = el => {
  const on = el?.querySelector('input:checked');
  if (on) el.scrollTop += on.getBoundingClientRect().top - el.getBoundingClientRect().top - 48;
};
function SetEditor({ d, sets, onClose, onSaved }) {
  const [{ data }] = useLoad(() => api('/api/problems'));
  const [sel, setSel] = useState({ class: sets.class.map(p => p.id), home: sets.home.map(p => p.id), extra: sets.extra.map(p => p.id) });
  const [busy, setBusy] = useState(false);
  const toggle = (k, id) => setSel(s => ({ ...s, [k]: s[k].includes(id) ? s[k].filter(x => x !== id) : [...s[k], id] }));
  const save = async () => { setBusy(true); try { await api(`/api/lessons/${d.id}/sets`, { method: 'PUT', body: sel }); toast('Маҷмӯаҳо захира шуданд.', { tone: 'ok' }); onSaved(); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); } };
  return html`<${Modal} title=${`Маҷмӯаҳо: ${d.title}`} onClose=${onClose} wide>
    ${!data ? html`<${Loading} inline />` : html`<div class="sededit">${['class', 'home', 'extra'].map(k => html`<div class="sed">
      <h3>${setName(d.kind, k, true)} <span class="cnt">${sel[k].length}</span></h3>
      <div class="sed-l" ref=${toChosen}>${TOPIC_KEYS.map(t => { const ps = data.filter(p => p.topic === t && p.version > 0); return ps.length ? html`<h4>${TOPIC[t]}</h4>${ps.map(p => html`<label class="ck"><input type="checkbox" checked=${sel[k].includes(p.id)} onChange=${() => toggle(k, p.id)} /><span>${p.title}</span></label>`)}` : null; })}</div>
    </div>`)}</div>
    <div class="row m-act"><button class="btn p" disabled=${busy} onClick=${save}>Захира кун</button><button class="btn ghost" onClick=${onClose}>Бекор кун</button></div>`}
  <//>`;
}

// Ҳифзи имтиҳон: нусхабардорӣ ва рафтан ба равзанаи дигар — вайронкунӣ (3 → блок)
const canFull = () => !!(document.fullscreenEnabled && document.documentElement.requestFullscreen);
const goFull = () => { if (canFull() && !document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); };
const leaveFull = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };

// Посбони имтиҳон: нусха/гузоштан манъ ва ҳисоб мешавад; рафтан ба равзанаи дигар, «Ақиб», баромадан аз экрани пурра,
// тугмаи Windows ва PrintScreen — ҳар кадом 1 вайронкунӣ. 3 → блоки худкор (дар сервер).
function useExamGuard(lid, active, onResult) {
  const last = useRef(0);
  const cb = useRef(onResult); cb.current = onResult;
  useEffect(() => {
    if (!active) return;
    let unloading = false, alive = true;
    const report = type => {
      if (window.__codelabReloading || unloading || !alive) return;
      const now = Date.now(); if (now - last.current < 1200) return; last.current = now;
      api(`/api/lessons/${lid}/violation`, { method: 'POST', body: { type } }).then(r => cb.current({ ...r, type })).catch(() => {});
    };
    const stop = type => e => { e.preventDefault(); e.stopPropagation(); report(type); };
    const L = [
      [document, 'copy', stop('copy'), true], [document, 'cut', stop('cut'), true], [document, 'paste', stop('paste'), true],
      [document, 'drop', stop('drop'), true], [document, 'contextmenu', e => e.preventDefault(), true],
      [document, 'visibilitychange', () => { if (document.visibilityState === 'hidden') report('leave'); }],
      [window, 'blur', () => report('leave')],
      [document, 'fullscreenchange', () => { if (canFull() && !document.fullscreenElement) report('fullscreen'); }],
      [window, 'keydown', e => { if (e.key === 'Meta' || e.key === 'OS') report('key'); }, true],
      [window, 'keyup', e => { if (e.key === 'PrintScreen') report('print'); }, true],
      [window, 'pagehide', () => {
        if (window.__codelabReloading || !alive) return;
        unloading = true;
        try { navigator.sendBeacon(`/api/lessons/${lid}/violation`, new Blob([JSON.stringify({ type: 'leave' })], { type: 'application/json' })); } catch {}
      }],
    ];
    L.forEach(([t, ev, f, c]) => t.addEventListener(ev, f, !!c));
    document.body.classList.add('exam-on');
    return () => {
      L.forEach(([t, ev, f, c]) => t.removeEventListener(ev, f, !!c));
      document.body.classList.remove('exam-on');
      // Аз саҳифаҳои ин имтиҳон баромад (тугмаи «Ақиб» ё пайванд) — вайронкунӣ
      if (!window.__codelabReloading && !location.hash.startsWith(`#/set/${lid}/`)) report('back');
      alive = false;
    };
  }, [lid, active]);
}

function ExamGate({ L, onAccept, busy, err, choices, accepted }) {
  const [ok, setOk] = useState(!!accepted);
  const [v, setV] = useState(null);
  const opts = ['class', 'home', 'extra'].filter(k => (choices?.[k] || 0) > 0);
  return html`<div class="page examgate">
    <header class="eg-h"><div class="kicker"><${Icon} n="shield" /><span>Имтиҳон</span></div><h1>${L.title}</h1>
      ${L.exam_end && html`<${Countdown} to=${L.exam_end} label="То анҷоми имтиҳон" size="mid" />`}</header>
    <div class="eg-b">
    <h2>Пеш аз оғоз шартҳоро бодиққат хонед:</h2>
    <ol class="rules">
      <li><span>Имтиҳон дар <b>экрани пурра</b> мегузарад.</span></li>
      <li><span><b>Нусха кардан (copy)</b>, <b>гузоштан (paste)</b> ва кашида овардани матн <b>манъ</b> аст.</span></li>
      <li><span>Рафтан ба <b>равзана, ҷадвалча ё барномаи дигар</b> (Alt+Tab, тугмаи Windows) <b>манъ</b> аст.</span></li>
      <li><span>Баромадан аз экрани пурра (<b>Esc</b>), тугмаи <b>«Ақиб»</b> ва аз нав бор кардани саҳифа <b>манъ</b> аст.</span></li>
      <li><span>Ҳар амали манъшуда — <b>1 вайронкунӣ</b>. Баъди <b>3 вайронкунӣ</b> шумо худкор <b>блок</b> мешавед.</span></li>
      <li><span>Блокро <b>танҳо устод</b> бардошта метавонад.</span></li>
      <li><span>Дар имтиҳон ишора нест. Вақте тамом кардед, «Имтиҳонро тамом кардам»-ро пахш кунед.</span></li>
      ${L.exam_end && html`<li><span>Имтиҳон соати <b>${fTime(L.exam_end)}</b> <b>худкор тамом мешавад</b> — пас аз он масъала фиристодан мумкин нест.</span></li>`}
    </ol>
    <h2 class="eg-vh">Вариантро интихоб кунед</h2>
    <div class="eg-vars" role="radiogroup" aria-label="Вариант">${opts.map(k => html`<button type="button" role="radio" aria-checked=${v === k ? 'true' : 'false'} class=${'eg-var' + (v === k ? ' on' : '') + ' v-' + k} onClick=${() => setV(k)}>
      <b>${VNAME[k]}</b><span>${`${choices[k]} масъала`}</span>${k === 'extra' ? html`<small>душвортар</small>` : ''}</button>`)}</div>
    <p class="eg-vnote muted">Шумо танҳо <b>як вариант</b>-ро ҳал мекунед. Пас аз ворид шудан вариантро <b>иваз кардан мумкин нест</b>.</p>
    <label class="eg-check"><input type="checkbox" checked=${ok} onChange=${e => setOk(e.target.checked)} /><span>Ман шартҳоро хондам ва <b>қабул дорам</b></span></label>
    ${err && html`<div class="err" role="alert"><${Icon} n="alert" s=${16} />${err}</div>`}
    <div class="eg-btns"><button class="btn p lg" disabled=${!ok || !v || busy} onClick=${() => onAccept(v)}>${busy ? html`<span class="spin"></span>` : ''}${v ? `Бо варианти ${VNAME[v]} ворид шав` : 'Ба имтиҳон ворид шав'}</button><a class="btn lg ghost" href="#/course">Ҳоло не</a></div>
    </div>
  </div>`;
}

function ExamWarn({ w, onClose }) {
  const left = 3 - w.count;
  return html`<div class="examwarn-bg" role="alertdialog" aria-modal="true" aria-labelledby="ew-h"><div class="examwarn">
    <div class="ew-dots" aria-hidden="true">${[1, 2, 3].map(i => html`<span class=${i <= w.count ? 'on' : ''}></span>`)}</div>
    <h2 id="ew-h">${`Вайронкунӣ ${w.count} аз 3`}</h2>
    <p class="ew-why">${VIOL[w.type]?.[1] || 'Ин амал дар имтиҳон манъ аст.'}</p>
    <p class="ew-left">${left === 1 ? 'Боз 1 вайронкунӣ — ва шумо блок мешавед!' : `Боз ${left} вайронкунӣ — ва шумо блок мешавед.`}</p>
    <button class="btn p lg" onClick=${onClose} autofocus>Фаҳмидам, идома медиҳам</button>
  </div></div>`;
}

const Blocked = () => html`<div class="lockcard blocked" role="alert"><${Icon} n="ban" s=${32} /><h1>Шумо аз имтиҳон блок шудед</h1>
  <p>3 вайронкунӣ шуд. Танҳо устод метавонад блокро бардорад — ба устод муроҷиат кунед.</p><a class="btn lg" href="#/course"><${Icon} n="left" />Ба нақшаи курс</a></div>`;

/** Саҳифаи маҷмӯа: рӯйхати масъалаҳо дар чап, масъала ва муҳаррир дар рост */
export function SetPage({ user, lid, kind, idx }) {
  const [{ data, loading, error }, reload] = useLoad(() => api(`/api/lessons/${lid}/sets`), [lid]);
  const [warn, setWarn] = useState(null);
  const [isFull, setIsFull] = useState(!!document.fullscreenElement);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(null);
  const [ending, setEnding] = useState(false);
  useEvents(ev => { if ((ev.type === 'submission' && ev.state === 'done') || (ev.type === 'lesson' && Number(ev.lesson_id) === Number(lid))) reload(true); }, [lid]);
  useEffect(() => { const f = () => setIsFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  const isExam = data?.lesson?.kind === 'exam' && user.role === 'student';
  const ex = data?.exam;
  const blocked = !!error?.data?.blocked;
  const active = isExam && !!ex?.accepted && !ex?.finished && !blocked;
  useExamGuard(lid, active, r => {
    if (r.ignored) return;
    if (r.blocked) { setWarn(null); leaveFull(); reload(true); return; }
    setWarn(r); reload(true);
  });
  useEffect(() => { if (blocked || ex?.finished) leaveFull(); }, [blocked, ex?.finished]);

  if (loading) return html`<${Loading} />`;
  if (blocked) return html`<${Blocked} />`;
  if (error && !data && error.data?.notStarted) return html`<${ExamWait} info=${error.data} onStart=${() => reload()} />`;
  if (error && !data && error.status === 403) return html`<div class="lockcard" data-testid="locked-day">
    <${Icon} n="lock" s=${32} /><h1>Ин рӯз ҳанӯз пӯшида аст</h1>
    <p>Вақте устод рӯзро мекушояд, масъалаҳо дар ин ҷо пайдо мешаванд. То он вақт рӯзҳои кушодаро иҷро кунед.</p>
    <a class="btn p lg" href="#/course"><${Icon} n="left" />Ба нақшаи курс</a></div>`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const L = data.lesson;
  if (user.role === 'teacher') {
    const ps = data.sets[kind] || [];
    return html`<div class="page"><header class="ph"><div><a class="lnk back" href=${`#/g/${L.group_id}?tab=course&day=${L.id}`}><${Icon} n="left" /><span>Ба рӯзи курс</span></a><h1>${L.title}</h1><p class="sub">${setName(L.kind, kind, true)} · <span>${`${ps.length} масъала`}</span></p></div></header>
      <ol class="setl">${ps.map((p, j) => html`<li><a class="rw" href=${'#/problem/' + p.id + '/edit'}><span class="rw-n tnum">${j + 1}</span><span class="grow t1">${p.title}</span><${Icon} n="right" cls="go" /></a></li>`)}</ol></div>`;
  }
  const all = ['class', 'home', 'extra'].flatMap(k => data.sets[k] || []);
  if (isExam && !ex.finished && (!ex.accepted || !ex.variant)) {
    const accept = async variant => { setBusy(true); setErr(null); goFull(); try { const r = await api(`/api/lessons/${lid}/exam/accept`, { method: 'POST', body: { variant } }); location.hash = `#/set/${lid}/${r.variant || variant}/0`; reload(true); } catch (e) { setErr(e.message); if (!ex.accepted) leaveFull(); } finally { setBusy(false); } };
    return html`<${ExamGate} L=${L} onAccept=${accept} busy=${busy} err=${err} choices=${ex.choices} accepted=${ex.accepted} />`;
  }
  if (isExam && ex.variant && kind !== ex.variant) kind = ex.variant;   // вариант як бор интихоб шуд — дигарашро дидан мумкин нест
  if (isExam && ex.finished) {
    const rows = ['class', 'home', 'extra'].flatMap(k => (data.sets[k] || []).map(p => ({ ...p, k })));
    const sv = rows.filter(p => p.solved).length;
    return html`<div class="page examdone">
      <div class="ed-l"><div class="kicker">${L.title}</div><h1>Натиҷаи имтиҳон</h1>
      ${ex.timeUp && html`<div class="notice warn">${`Вақти имтиҳон соати ${fTime(L.exam_end)} тамом шуд.`}</div>`}
      <${Score} solved=${sv} total=${rows.length} />
      <p class="muted">Ҳал шуд <b>${sv}</b> аз ${rows.length} масъала · ҳар масъала <b>10 хол</b></p>
      <a class="btn p lg" href="#/course"><${Icon} n="left" />Ба нақшаи курс</a></div>
      <ol class="examdone-list">${rows.map((p, j) => html`<li class=${'resrow' + (p.solved ? ' ok' : '')}>
        <span class="n tnum">${j + 1}</span><span class="t">${p.title}</span><span class="small muted">${VNAME[p.k]}</span>${p.solved ? html`<${Icon} n="check" label="ҳал шуд" />` : ''}<b class="pts tnum">${p.solved ? '+10' : '0'}</b></li>`)}</ol></div>`;
  }
  const ps = data.sets[kind] || [];
  if (!ps.length) return html`<div class="page"><${Empty} title="Дар ин маҷмӯа масъала нест" icon="problems"><a class="btn" href="#/course">Ба нақшаи курс</a><//></div>`;
  const i = Math.min(Math.max(0, Number(idx) || 0), ps.length - 1);
  const sv = ps.filter(p => p.solved).length;
  const count = ex?.count ?? 0;
  const href = (k, j) => `#/set/${lid}/${k}/${j}`;
  const finish = async () => { setBusy(true); try { await api(`/api/lessons/${lid}/exam/finish`, { method: 'POST' }); setEnding(false); leaveFull(); reload(true); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); } };
  return html`<div class=${'setlay' + (isExam ? ' examlay' : '')}>
    <aside class="setside" aria-label="Масъалаҳои маҷмӯа">
      ${!isExam && html`<a class="lnk back" href="#/course"><${Icon} n="left" /><span>Нақшаи курс</span></a>`}
      <div class="ss-t"><b>${L.title}</b><span class="muted small">${isExam ? 'Имтиҳон' : setName(L.kind, kind, true)}</span></div>
      ${isExam ? html`<div class="exinfo"><div class="examvar">Варианти <b>${VNAME[ex.variant]}</b></div>
        ${L.exam_end && html`<${Countdown} to=${L.exam_end} label="То анҷоми имтиҳон" size="side" note=${`Соати ${fTime(L.exam_end)} имтиҳон худкор тамом мешавад`} onEnd=${() => reload(true)} />`}
        <div class=${'examguard' + (count ? ' warn' : '')}><div class="eg-c"><span>Вайронкунӣ:</span> <b>${`${count} аз 3`}</b></div><p class="small muted">Copy, paste, рафтан ба равзанаи дигар, Esc ва «Ақиб» манъ аст.</p></div></div>` : html`<div class="settabs seg" role="tablist">${['class', 'home', 'extra'].filter(k => (data.sets[k] || []).length).map(k => { const s2 = data.sets[k]; return html`<a role="tab" aria-selected=${k === kind ? 'true' : 'false'} class=${'settab' + (k === kind ? ' on' : '')} href=${href(k, 0)}><span>${L.kind === 'exam' ? VNAME[k] : setName(L.kind, k)}</span><small class="tnum">${s2.filter(p => p.solved).length}/${s2.length}</small></a>`; })}</div>`}
      <div class="progcard"><span class="fig"><${Num} v=${sv} /><small>/${ps.length}</small></span><${Meter} done=${sv} total=${ps.length} label=${`Пешрафт ${sv}/${ps.length}`} />${sv === ps.length ? html`<div class="pdone v v-ok small">Ҳамаи масъалаҳо ҳал шуданд!</div>` : ''}</div>
      <nav class="setlist" aria-label="Масъалаҳои маҷмӯа">${ps.map((p, j) => html`<a href=${href(kind, j)} class=${'setitem' + (j === i ? ' on' : '') + (p.solved ? ' solved' : '')} aria-current=${j === i ? 'page' : undefined}>
        <span class="n tnum">${j + 1}</span><span class="t">${p.title}</span>${p.solved ? html`<${Icon} n="check" s=${16} label="ҳал шуд" cls="ok" />` : ''}</a>`)}</nav>
      ${isExam && html`<button class="btn finishbtn" onClick=${() => setEnding(true)}><${Icon} n="flag" />Имтиҳонро тамом кардам</button>`}
    </aside>
    ${isExam && L.exam_end && html`<div class="examtimer-pill"><${Icon} n="timer" /><${Countdown} to=${L.exam_end} size="pill" /></div>`}
    <div class="setmain">
      <${Workspace} key=${ps[i].id} user=${user} pid=${ps[i].id} lessonId=${Number(lid)} exam=${isExam} num=${i + 1}
        nav=${{ prev: i > 0 ? href(kind, i - 1) : null, next: i < ps.length - 1 ? href(kind, i + 1) : null }} exitHref=${isExam ? null : '#/course'} />
    </div>
    ${active && !isFull && canFull() && !warn && html`<div class="examwarn-bg"><div class="examwarn calm"><${Icon} n="max" s=${32} /><h2>Имтиҳон дар экрани пурра мегузарад</h2>
      <p class="ew-why">Барои идома додан тугмаро пахш кунед.</p>${L.exam_end && html`<${Countdown} to=${L.exam_end} label="То анҷоми имтиҳон" size="mid" />`}<button class="btn p lg" onClick=${goFull}>Ба экрани пурра баргард</button></div></div>`}
    ${warn && html`<${ExamWarn} w=${warn} onClose=${() => { setWarn(null); goFull(); }} />`}
    ${ending && html`<${Modal} title="Имтиҳонро тамом мекунед?" onClose=${() => setEnding(false)}>
      <p>Ҳал шуд: <b>${all.filter(p => p.solved).length}</b> аз ${all.length} масъала — <b>${all.filter(p => p.solved).length * 10} / ${all.length * 10} хол (${pct(all.filter(p => p.solved).length, all.length)}%)</b>.</p>
      <p>Баъд аз тамом кардан шумо ба ин имтиҳон <b>баргашта наметавонед</b> (танҳо устод метавонад боз кушояд).</p>
      <div class="row m-act"><button class="btn p" disabled=${busy} onClick=${finish}>Ҳа, тамом кардам</button><button class="btn" onClick=${() => setEnding(false)}>Не, идома медиҳам</button></div>
    <//>`}
  </div>`;
}
