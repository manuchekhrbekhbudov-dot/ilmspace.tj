// «Нақшаи курс»: ҳафта → рӯз → маҷмӯаҳо, саҳифаи маҷмӯа ва ҳифзи имтиҳон
import { html, useState, useEffect, useRef, api, useLoad, useEvents, Loading, ErrorBox, Empty, Modal, fTime, fDate, fWeekday, TOPIC, TOPIC_KEYS, toast, Countdown, serverNow, useTick } from './lib.js';
import { Workspace } from './workspace.js';

const SET = { class: 'Синфӣ', home: 'Хонагӣ', extra: 'Иловагӣ' };
const SET_LONG = { class: 'Вазифаи синфӣ', home: 'Вазифаи хонагӣ', extra: 'Вазифаи иловагӣ' };
const EXAM = { class: 'Имтиҳон A', home: 'Имтиҳон B', extra: 'Имтиҳони мураккаб' };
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
  const save = async () => { setBusy(true); try { await api(`/api/lessons/${d.id}/exam-time`, { method: 'PUT', body: { start, end } }); toast(`✓ Вақти имтиҳон: ${start} – ${end}`); onChanged(); } catch (e) { toast(e.message); } finally { setBusy(false); } };
  const clear = async () => { if (!confirm('Вақти имтиҳонро тоза кунем? Он гоҳ имтиҳонро бо тугмаи «Рӯзро кушо» дастӣ мекушоед.')) return; setBusy(true); try { await api(`/api/lessons/${d.id}/exam-time`, { method: 'PUT', body: { clear: true } }); toast('Вақти имтиҳон тоза шуд.'); onChanged(); } catch (e) { toast(e.message); } finally { setBusy(false); } };
  const ph = examPhase(d);
  const mins = (() => { const [a, b] = [start, end].map(x => x.split(':').map(Number)); return (b[0] * 60 + b[1]) - (a[0] * 60 + a[1]); })();
  return html`<div class=${'examtime ph-' + ph}>
    <div class="et-h"><span class="et-ico" aria-hidden="true">⏰</span><div><b>Вақти имтиҳон</b><div class="small muted">Дар вақти оғоз имтиҳон худкор кушода мешавад, дар вақти анҷом худкор баста мешавад. Шогирдон таймерро мебинанд.</div></div></div>
    ${d.exam_start && !edit ? html`
      <div class="et-now">
        <div class="et-range"><b>${dushHM(d.exam_start)}</b> <span>то</span> <b>${dushHM(d.exam_end)}</b></div>
        ${ph === 'before' && html`<${Countdown} to=${d.exam_start} label="То оғози имтиҳон" size="mid" onEnd=${onChanged} />`}
        ${ph === 'during' && html`<${Countdown} to=${d.exam_end} label="Имтиҳон меравад — то анҷом" size="mid" onEnd=${onChanged} />`}
        ${ph === 'after' && html`<div class="et-done">✓ Вақти имтиҳон тамом шуд</div>`}
      </div>
      <div class="row" style="margin-top:10px"><button class="btn" onClick=${() => setEdit(true)}>✎ Вақтро иваз кун</button><button class="btn ghost" disabled=${busy} onClick=${clear}>Тоза кун</button></div>`
    : html`<div class="et-form">
        <${HMPick} label="Оғоз" v=${start} set=${setStart} />
        <span class="et-dash">—</span>
        <${HMPick} label="Анҷом" v=${end} set=${setEnd} />
        <div class="et-len">${mins > 0 ? `${Math.floor(mins / 60) ? Math.floor(mins / 60) + ' соат ' : ''}${mins % 60 ? (mins % 60) + ' дақ.' : ''}` : '⚠ анҷом бояд баъд аз оғоз бошад'}</div>
      </div>
      <div class="row et-quick">${[60, 90, 120, 180].map(m => html`<button class="btn sm" onClick=${() => setEnd(addHM(start, m))}>${m / 60 >= 1 && m % 60 === 0 ? m / 60 + ' соат' : m === 90 ? '1,5 соат' : m + ' дақ.'}</button>`)}</div>
      <div class="row" style="margin-top:10px"><button class="btn p" disabled=${busy || mins <= 0} onClick=${save}>✓ Захира кун</button>${d.exam_start && html`<button class="btn" onClick=${() => setEdit(false)}>Бекор</button>`}</div>`}
  </div>`;
}

/** Шогирд: интизории оғози имтиҳон */
function ExamWait({ info, onStart }) {
  return html`<div class="page"><div class="examwait">
    <div class="eg-ico">⏳</div>
    <div class="kicker">Имтиҳон</div>
    ${info.title && html`<h1>${info.title}</h1>`}
    <p class="eg-lead">Имтиҳон соати <b>${fTime(info.exam_start)}</b> оғоз мешавад ва соати <b>${fTime(info.exam_end)}</b> тамом мешавад.</p>
    <${Countdown} to=${info.exam_start} label="То оғози имтиҳон монд" onEnd=${onStart} />
    <p class="muted">Ин саҳифаро пӯшед ҳам мешавад. Дар вақти оғоз тугмаи «Ба имтиҳон ворид шав» худкор пайдо мешавад.</p>
    <a class="btn lg" href="#/course">← Ба нақшаи курс</a>
  </div></div>`;
}
const pctColor = p => (p >= 80 ? 'var(--ok)' : p >= 50 ? 'var(--warn)' : 'var(--bad)');
export function ScoreRing({ solved, total, size = 170 }) {
  const p = pct(solved, total);
  return html`<div class="scorering" style=${`--p:${p};--c:${pctColor(p)};--sz:${size}px`} role="img" aria-label=${`${p} фоиз, ${solved * 10} аз ${total * 10} хол`}>
    <div class="sr-in"><b>${p}%</b><small>${solved * 10} / ${total * 10} хол</small></div></div>`;
}
const STATE = {
  live: ['● Дарс меравад', 'st-live'], today: ['Имрӯз', 'st-today'], done: ['Иҷро шуд', 'st-done'],
  progress: ['Дар ҷараён', 'st-progress'], planned: ['Кушода', 'st-open'], locked: ['Пӯшида', 'st-locked'], closed: ['Пӯшида', 'st-locked'],
};
const Icon = ({ name }) => html`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${{
  clock: html`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`,
  lock: html`<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>`,
  star: html`<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>`,
  check: html`<path d="M5 12.5l4.5 4.5L19 7.5"/>`,
  live: html`<circle cx="12" cy="12" r="4"/><path d="M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>`,
  chevron: html`<path d="M9 6l6 6-6 6"/>`,
}[name]}</svg>`;
const dayIcon = d => d.state === 'live' ? 'live' : d.state === 'done' ? 'check' : d.locked || d.state === 'closed' ? 'lock' : d.kind === 'exam' ? 'star' : 'clock';

function SetChip({ k, s, role, kind }) {
  if (!s.total) return null;
  const txt = role === 'student' ? `${s.solved}/${s.total}` : `${s.total} · ${s.complete}/${s.students} ҳал`;
  const full = role === 'student' && s.solved === s.total;
  return html`<span class=${`setchip set-${kind === 'exam' ? 'exam' : k}${full ? ' full' : ''}`}>${kind === 'exam' ? html`<${Icon} name="lock" /> ` : ''}${setName(kind, k)} (${txt})</span>`;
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
  return html`<div class=${embedded ? '' : 'page'}>
    <div class="course-head">
      <div>
        ${!embedded && html`<h1 class="course-title">${group.name}</h1>`}
        <div class="row" style="gap:8px;margin-top:6px">
          <span class="pill pill-acc">C++</span>
          ${live ? html`<span class="pill pill-live"><${Icon} name="live" /> Дарс меравад</span>` : html`<span class="pill">${openCount} аз ${all.length} рӯз кушода</span>`}
        </div>
      </div>
      <div class="timecard"><${Icon} name="clock" /><div><div class="kicker">Вақти дарс</div><b>${group.lesson_time}</b> <span class="muted small">(Душанбе)</span></div></div>
    </div>
    ${role === 'teacher' && html`<p class="muted small" style="margin:-4px 0 18px">Рӯзҳо барои шогирдон пӯшидаанд, то шумо онҳоро кушоед: рӯзро пахш кунед → «Рӯзро кушо». Оғози «Дарси зинда» ҳам рӯзро мекушояд.</p>`}
    ${role === 'student' && !openCount && html`<div class="notice info" style="margin-bottom:18px">Ҳанӯз ягон рӯз кушода нашудааст. Устод рӯзи дарсро мекушояд — он гоҳ масъалаҳо дар ин ҷо пайдо мешаванд.</div>`}
    <div class="col" style="gap:30px">${weeks.map(w => { const isCur = w.week === curWeek; const shown = wopen[w.week] ?? isCur; return html`<section class=${'wsec' + (shown ? '' : ' shut')}>
      <div class="weekhead" role="button" tabindex="0" onClick=${() => setWopen({ ...wopen, [w.week]: !shown })}><span class="weekicon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg></span>
        <div><b>Ҳафтаи ${w.week}</b><div class="muted small">${fDate(w.days[0].scheduled_at)} – ${fDate(w.days.at(-1).scheduled_at)}</div></div>
        <span class="pill pill-acc">${isCur ? 'ҳафтаи ҳозира' : `${w.days.length} рӯз`}</span><span class="wcaret">${shown ? '▴' : '▾'}</span></div>
      ${shown && html`<div class="days">${w.days.map(d => html`<button type="button" class=${'daycard' + (d.state === 'live' || d.state === 'today' ? ' hot' : '') + (d.locked ? ' locked' : '')} onClick=${() => setOpen(d)}
          aria-label=${`Ҳафтаи ${w.week}, ${d.kind === 'exam' ? 'имтиҳон' : 'рӯзи ' + d.day}`}>
        <div class="daytop">
          <span class=${'dayicon' + (d.kind === 'exam' ? ' exam' : '') + (d.state === 'done' || d.my?.finished ? ' done' : '')}><${Icon} name=${dayIcon(d.my?.finished ? { ...d, state: 'done' } : d)} /></span>
          <div class="daymeta"><div class="dayname">${d.kind === 'exam' ? `Ҳ${w.week} · Имтиҳон` : `Ҳ${w.week} · Рӯзи ${d.day}`}</div>
            <div class="muted small">${d.title}</div>
            <div class="muted small">${fWeekday(d.scheduled_at)}, ${fDate(d.scheduled_at)}</div>
            ${d.kind === 'exam' && d.exam_start && html`<div class="examchip">⏰ ${examRange(d)}</div>`}</div>
          <span class=${'state ' + STATE[d.my?.finished ? 'done' : d.state][1]}>${STATE[d.my?.finished ? 'done' : d.state][0]}</span>
        </div>
        <div class="daybottom">
          <div class="chips">${['class', 'home', 'extra'].map(k => html`<${SetChip} k=${k} s=${d.sets[k]} role=${role} kind=${d.kind} />`)}
            ${role === 'student' && d.kind === 'exam' && d.my?.finished && (() => { const sv = d.sets.class.solved + d.sets.home.solved + d.sets.extra.solved, tt = d.sets.class.total + d.sets.home.total + d.sets.extra.total; const p = pct(sv, tt);
              return tt ? html`<span class="chip pctchip" style=${`--c:${pctColor(p)}`} title=${`Натиҷаи имтиҳон: ${sv * 10} / ${tt * 10} хол`}>Натиҷа: ${p}%</span>` : ''; })()}
            ${d.exam?.blocked > 0 && html`<span class="chip bad">⛔ ${d.exam.blocked} блок</span>`}
            ${d.exam?.warned > 0 && html`<span class="chip warn">⚠ ${d.exam.warned} вайронкунӣ</span>`}</div>
          <span class="chev"><${Icon} name="chevron" /></span>
        </div>
      </button>`)}</div>`}
    </section>`; })}</div>
    ${open && html`<${DayPanel} d=${all.find(x => x.id === open.id) || open} role=${role} group=${group} onClose=${() => setOpen(null)} onChanged=${() => reload(true)} />`}
  </div>`;
}

function DayPanel({ d, role, group, onClose, onChanged }) {
  const [{ data, loading, error }, reload] = useLoad(() => d.locked ? Promise.resolve(null) : api(`/api/lessons/${d.id}/sets`), [d.id, d.locked]);
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { const k = e => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const replan = async () => {
    if (!confirm('Масъалаҳои ин рӯзро аз нақшаи курс аз нав гузорем? (Масалан, агар «Дарси омода» ба ин рӯз гузошта шуда бошад.)')) return;
    try { await api(`/api/lessons/${d.id}/replan`, { method: 'POST' }); toast('Рӯз аз нақшаи курс аз нав пур шуд.'); onChanged(); reload(true); } catch (e) { toast(e.message); }
  };
  const toggleOpen = async () => { setBusy(true); try { await api(`/api/lessons/${d.id}/open`, { method: 'POST', body: { opened: !d.opened } }); toast(d.opened ? 'Рӯз пӯшида шуд.' : 'Рӯз кушода шуд — шогирдон масъалаҳоро мебинанд.'); onChanged(); reload(true); } catch (e) { toast(e.message); } finally { setBusy(false); } };
  return html`<div class="drawer" role="dialog" aria-label="Маҷмӯаҳои рӯз">
    <div class="row" style="margin-bottom:6px;align-items:flex-start"><div style="flex:1">${group && html`<div class="dp-group">👥 ${group.name}</div>`}<div class="kicker">${d.kind === 'exam' ? `Ҳафтаи ${d.week} · Имтиҳон` : `Ҳафтаи ${d.week} · Рӯзи ${d.day}`} · ${fWeekday(d.scheduled_at)}, ${fDate(d.scheduled_at)}, ${fTime(d.scheduled_at)}</div><h2>${d.title}</h2></div>
      <button class="btn ghost icon-btn" onClick=${onClose} aria-label="Пӯшидан">✕</button></div>
    ${role === 'teacher' && html`<div class=${'opencard' + (d.opened ? ' on' : '')}>
      <div><b>${d.opened ? '🔓 Рӯз барои шогирдон кушода аст' : d.kind === 'exam' && d.exam_start ? `⏰ Имтиҳон соати ${fTime(d.exam_start)} худкор кушода мешавад` : '🔒 Рӯз барои шогирдон пӯшида аст'}</b><div class="small muted">${d.opened ? 'Шогирдони ҳамин гурӯҳ масъалаҳоро мебинанд ва ҳал мекунанд.' : d.kind === 'exam' && d.exam_start ? 'Ягон тугма пахш кардан лозим нест. Пеш аз оғоз шогирдон таймерро мебинанд.' : 'Шогирдони ҳамин гурӯҳ ба ин рӯз даромада наметавонанд.'}</div></div>
      <button class=${'btn ' + (d.opened ? '' : 'p')} disabled=${busy} onClick=${toggleOpen}>${d.opened ? 'Рӯзро пӯш' : 'Рӯзро кушо'}</button></div>`}
    ${role === 'teacher' && d.kind === 'exam' && html`<${ExamTime} d=${d} onChanged=${onChanged} />`}
    ${d.locked && d.kind === 'exam' && d.exam_start && examPhase(d) === 'before' ? html`<div class="examwait mini"><div class="kicker">⏳ Имтиҳон</div>
          <p class="eg-lead">Имтиҳон соати <b>${fTime(d.exam_start)}</b> оғоз мешавад ва соати <b>${fTime(d.exam_end)}</b> тамом мешавад.</p>
          <${Countdown} to=${d.exam_start} label="То оғози имтиҳон монд" size="mid" onEnd=${onChanged} /></div>`
    : d.locked ? html`<div class="notice" style="margin-top:12px">🔒 Ин рӯз ҳанӯз пӯшида аст. Устод онро мекушояд.</div>`
      : loading ? html`<${Loading} />` : error?.data?.notStarted ? html`<div class="examwait mini" style="margin-top:14px"><div class="kicker">⏳ Имтиҳон</div>
          <p class="eg-lead">Имтиҳон соати <b>${fTime(error.data.exam_start)}</b> оғоз мешавад ва соати <b>${fTime(error.data.exam_end)}</b> тамом мешавад.</p>
          <${Countdown} to=${error.data.exam_start} label="То оғози имтиҳон монд" size="mid" onEnd=${() => reload()} /></div>`
      : error ? html`<${ErrorBox} error=${error} retry=${reload} />` : html`<div class="col" style="margin-top:14px">
      ${role === 'teacher' && html`<div class="row" style="gap:10px">
        ${d.state === 'live' ? html`<a class="btn p lg" href=${'#/live/' + d.id}>▶ Ба дарси зинда</a>` : html`<button class="btn p lg" onClick=${async () => { try { await api(`/api/lessons/${d.id}/start`, { method: 'POST' }); location.hash = '#/live/' + d.id; } catch (e) { toast(e.message); } }}>▶ Дарсро оғоз кун</button>`}
        <a class="btn lg" href=${'#/report/' + d.id}>📊 Ҳисобот</a></div>
        <details class="moreopts"><summary>⚙️ Бештар (иваз кардани масъалаҳо)</summary><div class="row" style="margin-top:10px">
          <button class="btn" onClick=${() => setEdit(true)}>Маҷмӯаҳоро таҳрир кун</button>
          ${d.state !== 'live' && html`<button class="btn" title="Масъалаҳои ин рӯзро аз нақшаи курс аз нав мегузорад" onClick=${replan}>↺ Аз нақшаи курс</button>`}</div></details>`}
      ${role === 'student' && data.exam?.finished && (() => { const all = ['class', 'home', 'extra'].flatMap(k => data.sets[k]); const sv = all.filter(p => p.solved).length; const p = pct(sv, all.length);
        return all.length ? html`<div class="dayscore" style=${`--c:${pctColor(p)}`}><b>${p}%</b><div><div>Натиҷаи имтиҳон: <b>${sv * 10} / ${all.length * 10}</b> хол</div><div class="small muted">Ҳал шуд ${sv} аз ${all.length} масъала · ҳар масъала 10 хол</div></div></div>` : ''; })()}
      ${data.exam && !data.exam.finished && html`<div class="notice warn"><b>Имтиҳон.</b> Нусхабардорӣ (copy/paste) ва рафтан ба равзанаи дигар манъ аст. Пас аз 3 вайронкунӣ шумо блок мешавед. Ҳозир: ${data.exam.count}/3.</div>`}
      ${['class', 'home', 'extra'].map(k => { const ps = data.sets[k]; if (!ps.length) return null; const sv = ps.filter(p => p.solved).length;
        return html`<a class="card setcard" href=${`#/set/${d.id}/${k}`}>
          <div class="row"><span class=${'seticon set-' + (d.kind === 'exam' ? 'exam' : k)}>${k === 'class' ? '✓' : k === 'home' ? '⌂' : '+'}</span>
            <div style="flex:1;min-width:0"><b>${setName(d.kind, k, true)}</b><div class="muted small">${ps.length} масъала</div></div>
            <span class="chev"><${Icon} name="chevron" /></span></div>
          ${role === 'student' && html`<div class="row" style="margin-top:10px"><span class="small">Ҳал шуд <b>${sv} / ${ps.length}</b></span><div class="bar" style="flex:1"><i style=${`width:${(100 * sv) / ps.length}%`}></i></div></div>`}
        </a>`; })}
      ${role === 'teacher' && d.kind === 'exam' && html`<${ExamMonitor} lid=${d.id} d=${d} />`}
    </div>`}
    ${edit && html`<${SetEditor} d=${d} sets=${data.sets} onClose=${() => setEdit(false)} onSaved=${() => { setEdit(false); reload(true); onChanged(); }} />`}
  </div>`;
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
  return html`<ol class="exreasons">${reasons.map(r => html`<li><span class="exr-t">${fTime(r.created_at)}</span> ${VIOL[r.type]?.[0] || r.type}</li>`)}</ol>`;
}

function ExamMonitor({ lid, d }) {
  const [{ data }, reload] = useLoad(() => api(`/api/lessons/${lid}/exam`), [lid]);
  useEvents(ev => { if (ev.type === 'exam' && Number(ev.lesson_id) === Number(lid)) reload(true); }, [lid]);
  if (!data) return null;
  const unblock = async (uid, what) => { try { await api(`/api/lessons/${lid}/unblock`, { method: 'POST', body: { user_id: uid } }); toast(what); reload(true); } catch (e) { toast(e.message); } };
  const inExam = data.filter(r => r.accepted_at).length, blocked = data.filter(r => r.blocked).length;
  const st = r => r.blocked ? ['⛔ Блок', 'v-bad'] : r.finished_at ? ['✓ Тамом кард', 'v-ok'] : r.count ? [`⚠ ${r.count}/3`, 'v-warn'] : r.accepted_at ? ['● Дар имтиҳон', 'v-info'] : ['Ворид нашудааст', 'v-none'];
  const ph = examPhase(d);
  return html`<div class="card exammon"><div class="row" style="align-items:center"><h3 style="margin:0;flex:1">Назорати имтиҳон</h3>
    ${ph === 'during' && html`<${Countdown} to=${d.exam_end} size="pill" />`}${ph === 'after' && html`<span class="chip">⏰ тамом шуд</span>`}</div>
    <div class="small muted" style="margin-bottom:6px">Ворид шуданд: <b>${inExam}</b> аз ${data.length} · Блок: <b>${blocked}</b></div>
    ${!data.length ? html`<div class="muted small">Дар гурӯҳ шогирд нест.</div>` : data.map(r => { const [t, c] = st(r); return html`<div class="emrow">
      <b class="emname">${r.user.name}</b>${r.variant ? html`<span class="chip emvar">${VNAME[r.variant]}</span>` : ''}<span class="emscore" style=${`--c:${pctColor(r.percent)}`} title=${`Ҳал шуд ${r.solved} аз ${r.total}`}>${r.points}/${r.max} хол · ${r.percent}%</span><span class=${'v ' + c}>${t}</span>
      ${r.reasons?.length ? html`<div class="emwhy"><span class="small muted">Сабаб:</span><${ExamReasons} reasons=${r.reasons} /></div>` : ''}
      ${r.blocked ? html`<button class="btn sm p" onClick=${() => unblock(r.user.id, 'Блок бардошта шуд — шогирд боз ворид мешавад.')}>Блокро бардор</button>`
        : r.finished_at ? html`<button class="btn sm" onClick=${() => unblock(r.user.id, 'Имтиҳон барои шогирд боз кушода шуд.')}>Боз кушо</button>` : ''}
    </div>`; })}
  </div>`;
}

function SetEditor({ d, sets, onClose, onSaved }) {
  const [{ data }] = useLoad(() => api('/api/problems'));
  const [sel, setSel] = useState({ class: sets.class.map(p => p.id), home: sets.home.map(p => p.id), extra: sets.extra.map(p => p.id) });
  const [busy, setBusy] = useState(false);
  const toggle = (k, id) => setSel(s => ({ ...s, [k]: s[k].includes(id) ? s[k].filter(x => x !== id) : [...s[k], id] }));
  const save = async () => { setBusy(true); try { await api(`/api/lessons/${d.id}/sets`, { method: 'PUT', body: sel }); toast('Маҷмӯаҳо захира шуданд.'); onSaved(); } catch (e) { toast(e.message); } finally { setBusy(false); } };
  return html`<${Modal} title=${`Маҷмӯаҳо: ${d.title}`} onClose=${onClose} wide>
    ${!data ? html`<${Loading} />` : html`<div class="grid3">${['class', 'home', 'extra'].map(k => html`<div class="card" style="max-height:60vh;overflow:auto">
      <h3>${setName(d.kind, k, true)} (${sel[k].length})</h3>
      ${TOPIC_KEYS.map(t => { const ps = data.filter(p => p.topic === t && p.version > 0); return ps.length ? html`<div class="kicker" style="margin-top:8px">${TOPIC[t]}</div>${ps.map(p => html`<label style="display:block;padding:2px 0;font-size:14px"><input type="checkbox" checked=${sel[k].includes(p.id)} onChange=${() => toggle(k, p.id)} /> ${p.title}</label>`)}` : null; })}
    </div>`)}</div>
    <div class="row" style="margin-top:12px"><button class="btn p" disabled=${busy} onClick=${save}>Захира кун</button><button class="btn ghost" onClick=${onClose}>Бекор кун</button></div>`}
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

const VNAME = { class: 'A', home: 'B', extra: 'Мураккаб' };
function ExamGate({ L, onAccept, busy, err, choices, accepted }) {
  const [ok, setOk] = useState(!!accepted);
  const [v, setV] = useState(null);
  const opts = ['class', 'home', 'extra'].filter(k => (choices?.[k] || 0) > 0);
  return html`<div class="page"><div class="examgate">
    <div class="eg-ico">🛡️</div>
    <div class="kicker">Имтиҳон</div>
    <h1>${L.title}</h1>
    <p class="eg-lead">Пеш аз оғоз шартҳоро бодиққат хонед:</p>
    <ol class="rules">
      <li>Имтиҳон дар <b>экрани пурра</b> мегузарад.</li>
      <li><b>Нусха кардан (copy)</b>, <b>гузоштан (paste)</b> ва кашида овардани матн <b>манъ</b> аст.</li>
      <li>Рафтан ба <b>равзана, ҷадвалча ё барномаи дигар</b> (Alt+Tab, тугмаи Windows) <b>манъ</b> аст.</li>
      <li>Баромадан аз экрани пурра (<b>Esc</b>), тугмаи <b>«Ақиб»</b> ва аз нав бор кардани саҳифа <b>манъ</b> аст.</li>
      <li>Ҳар амали манъшуда — <b>1 вайронкунӣ</b>. Баъди <b>3 вайронкунӣ</b> шумо худкор <b>блок</b> мешавед.</li>
      <li>Блокро <b>танҳо устод</b> бардошта метавонад.</li>
      <li>Дар имтиҳон ишора нест. Вақте тамом кардед, «Имтиҳонро тамом кардам»-ро пахш кунед.</li>
      ${L.exam_end && html`<li>Имтиҳон соати <b>${fTime(L.exam_end)}</b> <b>худкор тамом мешавад</b> — пас аз он масъала фиристодан мумкин нест.</li>`}
    </ol>
    ${L.exam_end && html`<${Countdown} to=${L.exam_end} label="То анҷоми имтиҳон" size="mid" />`}
    <h2 class="eg-vh">Вариантро интихоб кунед</h2>
    <div class="eg-vars" role="radiogroup" aria-label="Вариант">${opts.map(k => html`<button type="button" role="radio" aria-checked=${v === k} class=${'eg-var' + (v === k ? ' on' : '') + ' v-' + k} onClick=${() => setV(k)}>
      <b>${VNAME[k]}</b><span>${choices[k]} масъала</span>${k === 'extra' ? html`<small>душвортар</small>` : ''}</button>`)}</div>
    <div class="eg-vnote">⚠️ Шумо танҳо <b>як вариант</b>-ро ҳал мекунед. Пас аз ворид шудан вариантро <b>иваз кардан мумкин нест</b>.</div>
    <label class="eg-check"><input type="checkbox" checked=${ok} onChange=${e => setOk(e.target.checked)} /> <span>Ман шартҳоро хондам ва <b>қабул дорам</b></span></label>
    ${err && html`<div class="err" role="alert">${err}</div>`}
    <div class="eg-btns"><button class="btn p lg" disabled=${!ok || !v || busy} onClick=${() => onAccept(v)}>${busy ? html`<span class="spin"></span>` : ''} ${v ? `Бо варианти ${VNAME[v]} ворид шав` : 'Ба имтиҳон ворид шав'}</button><a class="btn lg" href="#/course">Ҳоло не</a></div>
  </div></div>`;
}

function ExamWarn({ w, onClose }) {
  const left = 3 - w.count;
  return html`<div class="examwarn-bg" role="alertdialog" aria-modal="true" aria-labelledby="ew-h"><div class="examwarn">
    <div class="ew-ico">⚠️</div>
    <h2 id="ew-h">Вайронкунӣ ${w.count} аз 3</h2>
    <p class="ew-why">${VIOL[w.type]?.[1] || 'Ин амал дар имтиҳон манъ аст.'}</p>
    <div class="ew-dots" aria-hidden="true">${[1, 2, 3].map(i => html`<span class=${i <= w.count ? 'on' : ''}></span>`)}</div>
    <p class="ew-left">${left === 1 ? 'Боз 1 вайронкунӣ — ва шумо блок мешавед!' : `Боз ${left} вайронкунӣ — ва шумо блок мешавед.`}</p>
    <button class="btn p lg" onClick=${onClose} autofocus>Фаҳмидам, идома медиҳам</button>
  </div></div>`;
}

const Blocked = () => html`<div class="page"><div class="blocked" role="alert"><div class="blocked-ico">⛔</div><h1>Шумо аз имтиҳон блок шудед</h1>
  <p>3 вайронкунӣ шуд. Танҳо устод метавонад блокро бардорад — ба устод муроҷиат кунед.</p><a class="btn lg" href="#/course">← Ба нақшаи курс</a></div></div>`;

/** Саҳифаи маҷмӯа: рӯйхати масъалаҳо дар чап, масъала ва муҳаррир дар рост */
export function SetPage({ user, lid, kind, idx }) {
  const [{ data, loading, error }, reload] = useLoad(() => api(`/api/lessons/${lid}/sets`), [lid]);
  const [warn, setWarn] = useState(null);
  const [isFull, setIsFull] = useState(!!document.fullscreenElement);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(null);
  const [ask, setAsk] = useState(false);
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
  if (error && !data && error.status === 403) return html`<div class="page"><div class="lockcard" data-testid="locked-day">
    <div class="lk-ico" aria-hidden="true">🔒</div><h1>Ин рӯз ҳанӯз пӯшида аст</h1>
    <p class="muted">Вақте устод рӯзро мекушояд, масъалаҳо дар ин ҷо пайдо мешаванд. То он вақт рӯзҳои кушодаро иҷро кунед.</p>
    <a class="btn p lg" href="#/course">← Ба нақшаи курс</a></div></div>`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const L = data.lesson;
  if (user.role === 'teacher') {
    const ps = data.sets[kind] || [];
    return html`<div class="page"><a class="backbtn" href=${`#/g/${L.group_id}?tab=course&day=${L.id}`}>← Ба рӯзи курс</a><h1 style="margin:8px 0">${setName(L.kind, kind, true)}: ${L.title}</h1>${ps.map((p, j) => html`<div class="row" style="padding:6px 0"><span class="chip">${j + 1}</span><a href=${'#/problem/' + p.id + '/edit'}>${p.title}</a></div>`)}</div>`;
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
    return html`<div class="page"><div class="examdone">
      <h1>Натиҷаи имтиҳон</h1>
      <div class="muted" style="text-align:center">${L.title}</div>
      ${ex.timeUp && html`<div class="notice warn" style="text-align:center;margin-top:10px">⏰ Вақти имтиҳон соати ${fTime(L.exam_end)} тамом шуд.</div>`}
      <${ScoreRing} solved=${sv} total=${rows.length} />
      <p class="eg-lead" style="text-align:center">Ҳал шуд <b>${sv}</b> аз ${rows.length} масъала · ҳар масъала <b>10 хол</b></p>
      <div class="examdone-list">${rows.map((p, j) => html`<div class=${'resrow' + (p.solved ? ' ok' : '')}>
        <span class="n">${p.solved ? '✓' : j + 1}</span><span class="t">${p.title}</span><span class="small muted">${{ class: 'A', home: 'B', extra: 'Мураккаб' }[p.k]}</span><b class="pts">${p.solved ? '+10' : '0'}</b></div>`)}</div>
      <div style="text-align:center"><a class="btn p lg" href="#/course">← Ба нақшаи курс</a></div></div></div>`;
  }
  const ps = data.sets[kind] || [];
  if (!ps.length) return html`<div class="page"><${Empty} title="Дар ин маҷмӯа масъала нест"><a href="#/course">Ба нақшаи курс</a><//></div>`;
  const i = Math.min(Math.max(0, Number(idx) || 0), ps.length - 1);
  const sv = ps.filter(p => p.solved).length;
  const count = ex?.count ?? 0;
  const href = (k, j) => `#/set/${lid}/${k}/${j}`;
  const finish = async () => { setBusy(true); try { await api(`/api/lessons/${lid}/exam/finish`, { method: 'POST' }); setAsk(false); leaveFull(); reload(true); } catch (e) { toast(e.message); } finally { setBusy(false); } };
  return html`<div class=${'setlay' + (isExam ? ' examlay' : '')}>
    <aside class="setside" aria-label="Масъалаҳои маҷмӯа">
      ${!isExam && html`<a class="small backlink" href="#/course">← Нақшаи курс</a>`}
      <div class="kicker acc">${isExam ? 'Имтиҳон' : setName(L.kind, kind, true)}</div>
      <div class="small muted setlesson">${L.title}</div>
      ${isExam && ex.variant ? html`<div class="examvar">Варианти <b>${VNAME[ex.variant]}</b></div>` : html`<div class="settabs" role="tablist">${['class', 'home', 'extra'].filter(k => (data.sets[k] || []).length).map(k => { const s2 = data.sets[k]; return html`<a role="tab" aria-selected=${k === kind} class=${'settab' + (k === kind ? ' on' : '')} href=${href(k, 0)}>${L.kind === 'exam' ? { class: 'A', home: 'B', extra: 'Мураккаб' }[k] : setName(L.kind, k)}<small>${s2.filter(p => p.solved).length}/${s2.length}</small></a>`; })}</div>`}
      ${isExam && L.exam_end && html`<${Countdown} to=${L.exam_end} label="То анҷоми имтиҳон" size="side" note=${`Соати ${fTime(L.exam_end)} имтиҳон худкор тамом мешавад`} onEnd=${() => reload(true)} />`}
      ${isExam && html`<div class=${'examguard' + (count ? ' warn' : '')}>🛡️ Вайронкунӣ: <b>${count} аз 3</b><div class="small">Copy, paste, рафтан ба равзанаи дигар, Esc ва «Ақиб» манъ аст.</div></div>`}
      <div class="progcard">
        <div class="row"><span class="pico" aria-hidden="true">🔥</span><b>Пешрафт</b><div class="spacer"></div><b class="pnum">${sv}/${ps.length}</b></div>
        <div class="bar"><i style=${`width:${(100 * sv) / ps.length}%`}></i></div>
        ${sv === ps.length ? html`<div class="pdone">🎉 Ҳамаи масъалаҳо ҳал шуданд!</div>` : ''}
      </div>
      <div class="listcard">
        <div class="small muted">Гузашт: <b class="pnum2">${sv} / ${ps.length}</b></div>
        <nav class="setlist">${ps.map((p, j) => html`<a href=${href(kind, j)} class=${'setitem' + (j === i ? ' on' : '') + (p.solved ? ' solved' : '')} aria-current=${j === i ? 'page' : undefined}>
          <span class="n">${j + 1}</span><span class="t">${p.title}</span><span class=${'ok' + (p.solved ? '' : ' no')} aria-label=${p.solved ? 'ҳал шуд' : 'ҳал нашуд'}>${p.solved ? '✓' : ''}</span></a>`)}</nav>
      </div>
      ${isExam && html`<button class="btn finishbtn" onClick=${() => setAsk(true)}>✓ Имтиҳонро тамом кардам</button>`}
    </aside>
    ${isExam && L.exam_end && html`<div class="examtimer-pill"><${Countdown} to=${L.exam_end} size="pill" /></div>`}
    <main class="setmain">
      <${Workspace} key=${ps[i].id} user=${user} pid=${ps[i].id} lessonId=${Number(lid)} exam=${isExam} num=${i + 1}
        nav=${{ prev: i > 0 ? href(kind, i - 1) : null, next: i < ps.length - 1 ? href(kind, i + 1) : null }} exitHref=${isExam ? null : '#/course'} />
    </main>
    ${active && !isFull && canFull() && !warn && html`<div class="examwarn-bg"><div class="examwarn calm"><div class="ew-ico">⛶</div><h2>Имтиҳон дар экрани пурра мегузарад</h2>
      <p class="ew-why">Барои идома додан тугмаро пахш кунед.</p>${L.exam_end && html`<${Countdown} to=${L.exam_end} label="То анҷоми имтиҳон" size="mid" />`}<button class="btn p lg" onClick=${goFull}>Ба экрани пурра баргард</button></div></div>`}
    ${warn && html`<${ExamWarn} w=${warn} onClose=${() => { setWarn(null); goFull(); }} />`}
    ${ask && html`<${Modal} title="Имтиҳонро тамом мекунед?" onClose=${() => setAsk(false)}>
      <p>Ҳал шуд: <b>${all.filter(p => p.solved).length}</b> аз ${all.length} масъала — <b>${all.filter(p => p.solved).length * 10} / ${all.length * 10} хол (${pct(all.filter(p => p.solved).length, all.length)}%)</b>.</p>
      <p>Баъд аз тамом кардан шумо ба ин имтиҳон <b>баргашта наметавонед</b> (танҳо устод метавонад боз кушояд).</p>
      <div class="row"><button class="btn p" disabled=${busy} onClick=${finish}>Ҳа, тамом кардам</button><button class="btn" onClick=${() => setAsk(false)}>Не, идома медиҳам</button></div>
    <//>`}
  </div>`;
}
