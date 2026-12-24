// Журнал: ҳозирӣ ва холи ҳар рӯз (0–5), бонуси ҳафта, фоизи ҳафта ва миёна, диаграмма.
// Устод менависад; шогирд ҳамин ҷадвалро мебинад (бе шарҳҳо ва бе маълумоти падару модар).
import { html, useState, useEffect, useRef, api, useLoad, useEvents, Loading, ErrorBox, Empty, Modal, toast, fDateTime, fWeekday, store } from './lib.js';
import { Icon, Sec, intoView } from './ui.js';
import { ParentNote, Podium } from './extras.js';
import { ParentAccount } from './parent.js';

const KIND = { auto: 'Худкор (аз рӯи ҳолати рӯз)', absent: 'Ғоибӣ', late: 'Дермонӣ', behavior: 'Рафтор', other: 'Дигар' };
const KIND_SHORT = { auto: 'Худкор', absent: 'Ғоибӣ', late: 'Дермонӣ', behavior: 'Рафтор', other: 'Дигар' };
const WDS = ['Яш', 'Дш', 'Сш', 'Чш', 'Пш', 'Ҷм', 'Шб'];
const BAD = { tone: 'bad' };
const noon = d => new Date(d + 'T12:00:00Z');
const ddmm = d => d.split('-').reverse().join('.');
const came = a => a === 'present' || a === 'late';
const dayName = d => d.kind === 'exam' ? 'Имтиҳон' : `Рӯзи ${d.day}`;
const mean = v => v.length ? Math.round(v.reduce((a, x) => a + x, 0) / v.length) : null;
const weekAvg = (data, w) => { const i = data.weeks.indexOf(w); return mean(data.students.map(s => s.weeks[i].percent).filter(x => x != null)); };
const Pct = ({ v }) => v == null ? html`<span class="muted">–</span>` : html`<b class=${'pct' + (v < 50 ? ' lo' : '')}>${v}%</b>`;

export function Journal({ gid }) {
  const [{ data, loading, error }, reload] = useLoad(() => api(gid ? `/api/groups/${gid}/journal` : '/api/my/journal'), [gid]);
  const [open, setOpen] = useState({});
  const [cm, setCm] = useState(null);      // шарҳ: { student, day }
  const [info, setInfo] = useState(null);  // маълумоти шогирд
  const [note, setNote] = useState(null);  // паём ба волидон
  const [full, setFull] = useState(false); // ҷадвали пурраи ҳафта
  useEvents(ev => { if (ev.type === 'journal' || ev.type === 'exam') reload(true); }, [gid]);
  if (loading) return html`<${Loading} />`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const T = data.role === 'teacher';
  /** Сабт: дар хато — паём ва маълумоти ҳақиқии сервер. Бармегардонад: сабт шуд ё не */
  const act = async (fn, what) => {
    try { await fn(); reload(true); if (what) toast(`${what} сабт шуд. Иваз кардан мумкин аст — қимати дигарро интихоб кунед.`, { tone: 'ok' }); return true; }
    catch (e) { toast('Сабт нашуд: ' + e.message, BAD); reload(true); return false; }
  };
  const lastGraded = [...data.weeks].reverse().find(w => w.graded) || data.weeks[0];
  const isOpen = w => open[w.week] ?? w.week === lastGraded?.week;
  // Аввал ҳафтаи ҳозира ва гузаштаҳо, баъд ҳафтаҳои оянда
  const begun = w => w.graded || w.days[0].date <= data.today, weeks = [...data.weeks.filter(begun).reverse(), ...data.weeks.filter(w => !begun(w))];
  return html`<div class=${gid ? 'journal' : 'page journal'}>
    ${!gid && html`<header class="ph"><div><div class="kicker">${data.group.name}</div><h1>Журнал</h1></div></header>`}
    ${T && !full ? html`<${DayJournal} data=${data} act=${act} onComment=${(st, d) => setCm({ s: st, d })} onNote=${setNote} onFull=${() => setFull(true)} />` : html`
      ${T && html`<button class="lnk back" onClick=${() => setFull(false)}><${Icon} n="left" /><span>Журнали рӯз (содда)</span></button>
      <ul class="jtools">
        <li><a href=${`/api/groups/${gid}/journal.xlsx`} download><${Icon} n="sheet" s=${24} /><span><b>Ба Excel</b><small>Ҷадвал барои чоп ё директор</small></span></a></li>
        <li><a href=${`#/cert/${gid}`}><${Icon} n="award" s=${24} /><span><b>Шаҳодатномаҳо</b><small>PDF барои ҳамаи шогирдон</small></span></a></li>
        <li><div><${Icon} n="mail" s=${24} /><span><b>Паём ба волидон</b><small>Дар ҷадвал нишонаи мактубро назди номи шогирд пахш кунед</small></span></div></li>
      </ul>`}
      <${Podium} data=${data} />
      <${Chart} data=${data} />
      <div class="sec jweeks">${weeks.map(w => { const on = isOpen(w), avg = weekAvg(data, w); return html`<section class=${'jwk' + (on ? ' on' : '')} key=${w.week}>
        <button class="jwk-h" aria-expanded=${on ? 'true' : 'false'} onClick=${() => setOpen({ ...open, [w.week]: !on })}>
          <b>${`Ҳафтаи ${w.week}`}</b><span class="jwk-d tnum">${ddmm(w.days[0].date)} – ${ddmm(w.days[w.days.length - 1].date)}</span>
          ${avg != null ? html`<span class="jwk-a"><span>миёнаи гурӯҳ</span> <${Pct} v=${avg} /></span>` : ''}<${Icon} n="open" cls="jwk-c" /></button>
        ${on && html`<${WeekTable} w=${w} data=${data} T=${T} act=${act} onComment=${(s, d) => setCm({ s, d })} onInfo=${setInfo} onNote=${setNote} gid=${gid} />`}
      </section>`; })}</div>
      <div class="jhelp"><p>Холи ҳар рӯз аз 0 то 5; холи имтиҳонро устод худаш муайян мекунад (масалан, аз 15). <b>Фоизи ҳафта</b> = (ҷамъи холҳо + бонус) ÷ (ҷамъи холҳои ҳадди аксар) × 100.</p>
        <p><b>Миёна</b> = ҷамъи фоизи ҳафтаҳо ÷ шумораи ҳафтаҳо (масалан, 100% ва 40% → 70%). Рӯзи имтиҳон хол худкор аз натиҷаи имтиҳон гузошта мешавад.</p></div>`}
    ${cm && html`<${Comments} s=${cm.s} d=${cm.d} onClose=${() => { setCm(null); reload(true); }} />`}
    ${info && html`<${InfoCard} s=${info} gid=${gid} onNote=${() => { setNote(info); setInfo(null); }} onClose=${() => { setInfo(null); reload(true); }} />`}
    ${note && html`<${ParentNote} gid=${gid} s=${note} onClose=${() => setNote(null)} />`}
  </div>`;
}

// ───── Журнали рӯз: ҳар шогирд — ҳозирӣ ва хол бо як пахш ─────
function DayJournal({ data, act, onComment, onNote, onFull }) {
  const days = data.weeks.flatMap((w, wi) => w.days.map((d, di) => ({ ...d, wi, di, week: w.week })));
  const [i, setI] = useState(() => { const t = days.findIndex(d => d.date === data.today); return t >= 0 ? t : Math.max(0, days.filter(d => d.date < data.today).length - 1); });
  const at = Math.max(0, Math.min(days.length - 1, i)), d = days[at];
  // Интихоб дарҳол намоён мешавад; вақте сервер тасдиқ кунад, қимати худи ӯ мемонад
  const [mark, setMark] = useState({});
  const own = st => st.weeks[d.wi].days[d.di];
  useEffect(() => { setMark({}); }, [at]);
  useEffect(() => { setMark(m => Object.fromEntries(Object.entries(m).filter(([id, v]) => { const st = data.students.find(s => String(s.id) === id); return st && Object.entries(v).some(([k, x]) => (own(st)[k] ?? null) !== x); }))); }, [data]);
  if (!d) return html`<p class="muted">Ҳанӯз дарс нест.</p>`;
  const cell = st => ({ ...own(st), ...mark[st.id] });
  const put = async (st, patch, path, body, what) => {
    setMark(m => ({ ...m, [st.id]: { ...m[st.id], ...patch } }));
    if (!await act(() => api(`/api/lessons/${d.id}/${path}`, { method: 'PUT', body: { user_id: st.id, ...body } }), what)) setMark(m => { const n = { ...m }; delete n[st.id]; return n; });
  };
  const setAtt = (st, v) => put(st, { att: v }, 'attendance', { status: v });
  const setScore = (st, v) => put(st, { score: v }, 'score', { score: v }, v == null ? null : `Холи ${v} барои ${st.name}`);
  const wk = data.weeks[d.wi], dd = wk.days[d.di], n = data.students.length, today = d.date === data.today;
  const present = data.students.filter(st => came(cell(st).att)).length, scored = data.students.filter(st => cell(st).score != null).length;
  return html`<section class="jd">
    <div class="jd-w"><button class="tool" disabled=${at <= 0} onClick=${() => setI(at - 1)} aria-label="Рӯзи пешина"><${Icon} n="prev" /></button>
      <div class="jd-days" role="group" aria-label=${`Ҳафтаи ${d.week}`}>${wk.days.map((x, k) => html`<button class=${'jd-day' + (k === d.di ? ' on' : '') + (x.date === data.today ? ' today' : '')} aria-pressed=${k === d.di ? 'true' : 'false'} onClick=${() => setI(at - d.di + k)} key=${x.id}><small>${WDS[noon(x.date).getUTCDay()]}</small><b class="tnum">${x.date.slice(8)}</b></button>`)}</div>
      <button class="tool" disabled=${at >= days.length - 1} onClick=${() => setI(at + 1)} aria-label="Рӯзи навбатӣ"><${Icon} n="next" /></button>
      <button class="lnk jd-full" onClick=${onFull}><${Icon} n="sheet" /><span>Ҷадвали пурраи ҳафта, график ва Excel</span></button></div>
    <header class="jd-h">
      <div class="jd-ti"><div class="kicker"><span>${`Ҳафтаи ${d.week}`}</span><span>${dayName(d)}</span></div>
        <h2>${today ? 'Имрӯз' : html`<span class="cap1">${fWeekday(noon(d.date))}</span>`}<span class="jd-dt tnum">${ddmm(d.date)}</span></h2><p class="muted">${d.title}</p></div>
      <div class="jd-f"><div><b class="fig">${present}<small>/${n}</small></b><span>Ҳозир</span></div><div><b class="fig">${scored}<small>/${n}</small></b><span>Хол</span></div>
        ${d.kind === 'exam' && html`<div><${MaxEdit} d=${dd} act=${act} /><span>Холи имтиҳон</span></div>`}</div>
      <button class="btn p" onClick=${() => act(() => api(`/api/lessons/${d.id}/attendance/all`, { method: 'POST', body: { status: 'present' } }), 'Ҳама ҳозир')}><${Icon} n="check" />Ҳама ҳозиранд</button>
    </header>
    <ol class="jd-l" key=${at}>${data.students.map((st, k) => { const c = cell(st), ab = c.att === 'absent', ok = came(c.att); return html`<li class=${'jd-r' + (ab ? ' abs' : '')} key=${st.id}>
      <span class="ls-n tnum">${k + 1}</span><b class="jd-n">${st.name}</b>
      <div class="jd-a" role="group" aria-label=${'Ҳозирӣ: ' + st.name}>
        <button class=${'jd-b' + (ok ? (c.att === 'late' ? ' on late' : ' on ok') : '')} aria-pressed=${ok ? 'true' : 'false'} onClick=${() => setAtt(st, 'present')}><${Icon} n=${c.att === 'late' ? 'clock' : 'check'} s=${16} /><span>${c.att === 'late' ? 'Дер омад' : 'Ҳозир'}</span></button>
        <button class=${'jd-b' + (ab ? ' on bad' : '')} aria-pressed=${ab ? 'true' : 'false'} onClick=${() => setAtt(st, 'absent')}><${Icon} n="x" s=${16} /><span>Ғоиб</span></button></div>
      <div class=${'jd-s' + (dd.max > 5 ? ' inp' : '')} role="group" aria-label=${'Хол: ' + st.name}>${dd.max > 5 ? html`<${ScoreInput} c=${c} max=${dd.max} s=${st} act=${act} /><span class="muted">/ ${dd.max}</span>`
        : [0, 1, 2, 3, 4, 5].map(v => html`<button class=${'jd-b' + (c.score === v ? ' on' : '')} disabled=${ab} aria-pressed=${c.score === v ? 'true' : 'false'} onClick=${() => setScore(st, c.score === v ? null : v)} aria-label=${`Хол ${v}`}>${v}</button>`)}</div>
      <div class="jd-t"><button class=${'tool' + (c.comments ? ' has' : '')} title="Шарҳ" aria-label=${'Шарҳ: ' + st.name} onClick=${() => onComment(st, dd)}><${Icon} n="comment" />${c.comments ? html`<small>${c.comments}</small>` : ''}</button>
        <button class="tool" title="Паём ба волидон" aria-label=${'Паём ба волидон: ' + st.name} onClick=${() => onNote(st)}><${Icon} n="mail" /></button></div>
    </li>`; })}</ol>
    <p class="hint jd-foot">Ҳар тағйир худкор захира мешавад.</p>
  </section>`;
}

// ───── Ҷадвали пурраи ҳафта ─────
const ATT_IC = { present: ['check', 'v-ok', 'Ҳозир'], late: ['clock', 'v-warn', 'Дер омад'], absent: ['x', 'v-bad', 'Ғоиб'] };
function WeekTable({ w, data, T, act, onComment, onInfo, onNote, gid }) {
  const wi = data.weeks.indexOf(w), wrap = useRef(null);
  // Дар экрани танг ҷадвал худаш то рӯзи имрӯз (ё рӯзи охирини холдор) мелағжад
  useEffect(() => { const el = wrap.current, th = el?.querySelector('.today') || [...(el?.querySelectorAll('.jt-d') || [])].filter((_, k) => data.students.some(s => s.weeks[wi].days[k]?.score != null)).at(-1); if (th && el.scrollWidth > el.clientWidth) el.scrollLeft = th.offsetLeft + th.offsetWidth - el.clientWidth + 24; }, [w.week]);
  const allPresent = d => data.students.length > 0 && data.students.every(s => came(s.weeks[wi].days.find(x => x.id === d.id)?.att));
  const setAtt = (s, c, on) => act(() => api(`/api/lessons/${c.id}/attendance`, { method: 'PUT', body: { user_id: s.id, status: on ? 'present' : 'absent' } }));
  const setScore = (s, c, v) => act(() => api(`/api/lessons/${c.id}/score`, { method: 'PUT', body: { user_id: s.id, score: v === '' ? null : Number(v) } }), v === '' ? 'Хол тоза шуд —' : `Холи ${v} барои ${s.name}`);
  return html`<div class="tscroll jt-w" ref=${wrap}><table class=${'jt' + (T ? ' edit' : '')}>
    <thead>
      <tr><th rowspan="2" class="jt-n">Донишҷӯён</th>
        ${w.days.map(d => html`<th colspan="2" class=${'jt-d' + (d.date === data.today ? ' today' : '')} key=${d.id}><b class="tnum">${ddmm(d.date).slice(0, 5)}</b><small>${dayName(d)}</small>${T && d.kind === 'exam' ? html`<${MaxEdit} d=${d} act=${act} />` : d.max > 5 ? html`<small>${`аз ${d.max}`}</small>` : ''}</th>`)}
        <th rowspan="2" class="jt-x">Бонус</th><th rowspan="2" class="jt-x">Ҳафта</th><th rowspan="2" class="jt-x">Миёна</th></tr>
      <tr>${w.days.map(d => html`<th class="jt-sa">${T ? html`<label title="Ҳамаро «омад» қайд кун"><input type="checkbox" checked=${allPresent(d)} aria-label="Ҳамаро «омад» қайд кун"
          onChange=${e => act(() => api(`/api/lessons/${d.id}/attendance/all`, { method: 'POST', body: { status: e.target.checked ? 'present' : null } }))} /> <span>Ҳоз.</span></label>` : 'Ҳоз.'}</th><th class="jt-ss">Хол</th>`)}</tr>
    </thead>
    <tbody>${data.students.map((s, i) => { const sw = s.weeks[wi]; return html`<tr class=${!T && s.id === data.me ? 'me' : ''} key=${s.id}>
      <th scope="row" class="jt-n"><span class="jt-i"><span class="tnum">${i + 1}</span>${T ? html`<button class="jt-b" onClick=${() => onInfo(s)}>${s.name}</button><button class="tool" title="Паём ба волидон" aria-label=${'Паём ба волидон: ' + s.name} onClick=${() => onNote(s)}><${Icon} n="mail" s=${16} /></button>` : html`<span>${s.name}</span>`}</span></th>
      ${sw.days.map((c, ci) => { const A = ATT_IC[c.att]; return html`<td class="jt-a">${T ? html`<span class="jt-ac">
          <input type="checkbox" aria-label=${'Ҳозирӣ: ' + s.name} checked=${came(c.att)} class=${c.att === 'late' ? 'late' : c.att === 'absent' ? 'absent' : ''} onChange=${e => setAtt(s, c, e.target.checked)} />
          <button class=${'jt-c' + (c.comments ? ' has' : '')} title="Шарҳ" aria-label=${'Шарҳ: ' + s.name} onClick=${() => onComment(s, w.days.find(d => d.id === c.id))}><${Icon} n="comment" s=${16} /></button></span>`
          : A ? html`<span class=${'v ' + A[1]} role="img" aria-label=${A[2]} title=${A[2]}><${Icon} n=${A[0]} s=${16} /></span>` : html`<span class="muted">·</span>`}</td>
        <td class="jt-s">${T
          ? (w.days[ci].max > 5 ? html`<${ScoreInput} c=${c} max=${w.days[ci].max} s=${s} act=${act} />` : html`<select class=${'jt-sel' + (c.auto ? ' auto' : '')} aria-label=${'Хол: ' + s.name} value=${c.score ?? ''} title=${c.auto ? 'Аз натиҷаи имтиҳон' : ''} onChange=${e => setScore(s, c, e.target.value)}>
              <option value="">–</option>${[0, 1, 2, 3, 4, 5].map(n => html`<option value=${n}>${n}</option>`)}</select>`)
          : html`<span class=${'tnum' + (c.score == null ? ' muted' : '')}>${c.score ?? '–'}${w.days[ci].max > 5 && c.score != null ? html`<small>/${w.days[ci].max}</small>` : ''}</span>`}</td>`; })}
      <td class="jt-x">${T ? html`<input class="jt-num" type="number" min="-30" max="30" value=${sw.bonus || ''} placeholder="0" aria-label=${'Бонус: ' + s.name}
          onChange=${e => act(() => api(`/api/groups/${gid}/bonus`, { method: 'PUT', body: { user_id: s.id, week: w.week, bonus: Number(e.target.value) || 0 } }))} />` : html`<span class=${'tnum' + (sw.bonus ? '' : ' muted')}>${sw.bonus || '–'}</span>`}</td>
      <td class="jt-x"><${Pct} v=${sw.percent} /></td>
      <td class="jt-x"><${Pct} v=${s.overall} /></td>
    </tr>`; })}</tbody>
  </table></div>`;
}
/** Холи ҳадди аксари имтиҳон (масалан, 15) — устод худаш мегузорад */
function MaxEdit({ d, act }) {
  const save = v => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 100 || n === d.max) return; act(() => api(`/api/lessons/${d.id}/max-score`, { method: 'PUT', body: { max: n } }), `Холи ҳадди аксари имтиҳон: ${n}`); };
  return html`<label class="jmax" title="Холи ҳадди аксари имтиҳон"><span>аз</span> <input class="jt-num" type="number" min="1" max="100" value=${d.max} aria-label="Холи ҳадди аксари имтиҳон" onChange=${e => save(e.target.value)} onKeyDown=${e => e.key === 'Enter' && e.currentTarget.blur()} /></label>`;
}
/** Хол бо рақам (вақте ҳадди аксар аз 5 зиёд аст) */
function ScoreInput({ c, max, s, act }) {
  const save = v => {
    if (v === '') { if (c.score != null) act(() => api(`/api/lessons/${c.id}/score`, { method: 'PUT', body: { user_id: s.id, score: null } }), 'Хол тоза шуд —'); return; }
    const n = Number(v); if (!Number.isInteger(n) || n < 0 || n > max) { toast(`Хол бояд аз 0 то ${max} бошад.`, { tone: 'warn' }); return; }
    if (n !== c.score) act(() => api(`/api/lessons/${c.id}/score`, { method: 'PUT', body: { user_id: s.id, score: n } }), `Холи ${n} барои ${s.name}`);
  };
  return html`<input class=${'jt-num' + (c.auto ? ' auto' : '')} type="number" min="0" max=${max} value=${c.score ?? ''} placeholder="–" aria-label=${'Хол: ' + s.name} title=${c.auto ? 'Аз натиҷаи имтиҳон (худкор)' : ''}
    onChange=${e => save(e.target.value)} onKeyDown=${e => e.key === 'Enter' && e.currentTarget.blur()} />`;
}

// ───── Диаграмма: ҳар шогирд — хати борики хокистарӣ, интихобшуда — кабуд, миёнаи гурӯҳ — хати нуқтадор ─────
function Chart({ data }) {
  const weeks = data.weeks.filter(w => w.graded);
  const [sel, setSel] = useState(() => data.students.some(s => s.id === data.me) ? data.me : '');
  const [hov, setHov] = useState(null);   // { id, i } — нуқтаи назди ишоратгар
  const box = useRef(null); const [W, setW] = useState(0);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const put = () => setW(el.clientWidth); put();
    if (!window.ResizeObserver) { addEventListener('resize', put); return () => removeEventListener('resize', put); }
    const ro = new ResizeObserver(put); ro.observe(el); return () => ro.disconnect();
  }, [weeks.length > 0]);
  const pick = html`<select class="i" value=${sel} onChange=${e => setSel(Number(e.target.value) || '')} aria-label="Шогирдро интихоб кунед"><option value="">Ҳамаи шогирдон</option>${data.students.map(s => html`<option value=${s.id}>${s.name}</option>`)}</select>`;
  if (!weeks.length) return html`<${Sec} title="Фоизи ҳафтаҳо"><p class="muted">Диаграмма пас аз гузоштани аввалин холҳо пайдо мешавад.</p><//>`;
  // Андозаҳо бо пикселҳои воқеӣ — матни диаграмма дар телефон ҳам хоно мемонад
  const H = W < 600 ? 264 : 320, L = 44, top = 26, bot = 34, xm = W - 30, gap = Math.max(64, W * .12), x0 = L + (W < 600 ? 22 : 40), x1 = xm - gap;
  const n = weeks.length, x = i => i === n ? xm : n === 1 ? (x0 + x1) / 2 : x0 + (i * (x1 - x0)) / (n - 1), y = v => top + ((100 - v) * (H - top - bot)) / 100;
  const line = (id, name, vals) => ({ id, name, pts: vals.map((v, i) => v == null ? null : { i, v, x: x(i), y: y(v) }).filter(Boolean) });
  const lines = data.students.map(s => line(s.id, s.name, [...weeks.map(w => s.weeks[data.weeks.indexOf(w)].percent), s.overall]));
  const avg = line('avg', 'Миёнаи гурӯҳ', [...weeks.map(w => weekAvg(data, w)), mean(data.students.map(s => s.overall).filter(v => v != null))]);
  const path = l => l.pts.filter(p => p.i < n).map((p, k) => `${k ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
  const act = lines.find(l => l.id === (hov?.id ?? sel)), hp = hov && act?.pts.find(p => p.i === hov.i);
  const near = e => {
    const r = box.current.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; let best = null;
    for (const l of lines) for (const p of l.pts) { const d = Math.hypot((p.x - px) * 1.6, p.y - py); if (!best || d < best.d) best = { d, id: l.id, i: p.i }; }
    return best && best.d < 90 ? best : null;
  };
  return html`<${Sec} title="Фоизи ҳафтаҳо" aside=${pick} cls="jch">
    <div class="jch-b" ref=${box} onPointerMove=${e => e.pointerType === 'mouse' && setHov(near(e))} onPointerLeave=${() => setHov(null)} onClick=${e => { const p = near(e); if (p) setSel(p.id === sel && !data.me ? '' : p.id); }}>
      ${W > 0 && html`<svg width=${W} height=${H} role="img" aria-label="Диаграммаи фоизи ҳафтаҳо">
        ${[0, 25, 50, 75, 100].map(v => html`<g><line x1=${L} x2=${W} y1=${y(v)} y2=${y(v)} class=${v ? 'grid' : 'base'} /><text x="0" y=${y(v) + 5}>${v}${v === 100 ? '%' : ''}</text></g>`)}
        <line x1=${xm - gap / 2} x2=${xm - gap / 2} y1=${top} y2=${H - bot} class="grid" />
        ${weeks.map((w, i) => html`<text x=${x(i)} y=${H - 8} text-anchor="middle">${W < 600 ? `Ҳ${w.week}` : `Ҳафтаи ${w.week}`}</text>`)}<text x=${W} y=${H - 8} text-anchor="end">Миёна</text>
        ${lines.map(l => l !== act && html`<g class="oth"><path d=${path(l)} />${l.pts.filter(p => n === 1 || p.i === n).map(p => html`<circle cx=${p.x} cy=${p.y} r="3" />`)}</g>`)}
        <g class="avg"><path d=${path(avg)} />${avg.pts.filter(p => n === 1 || p.i === n).map(p => html`<line x1=${p.x - 11} x2=${p.x + 11} y1=${p.y} y2=${p.y} />`)}</g>
        ${act && html`<g class="sel"><path d=${path(act)} />${act.pts.map(p => html`<circle cx=${p.x} cy=${p.y} r="5" /><text x=${p.x} y=${p.y < 44 ? p.y + 24 : p.y - 13} text-anchor="middle">${p.v}%</text>`)}</g>`}
      </svg>`}
      ${hp && html`<div class=${'jch-t' + (hp.x > W - 150 ? ' l' : hp.x < 150 ? ' r' : '')} style=${`left:${hp.x}px;top:${hp.y}px`}><b>${hp.v}%</b><span>${act.name}</span></div>`}
    </div>
    <ul class="jch-k">${act ? html`<li class="k1"><i></i><span data-noi18n>${act.name}</span></li>` : ''}<li class="k2"><i></i><span>Миёнаи гурӯҳ</span></li><li class="k3"><i></i><span>${act ? 'Шогирдони дигар' : 'Шогирдон'}</span></li></ul><//>`;
}

// ───── Шарҳҳои рӯз (танҳо устод мебинад) ─────
function Comments({ s, d, onClose }) {
  const [{ data, loading }, reload] = useLoad(() => api(`/api/lessons/${d.id}/jcomments?user_id=${s.id}`), [d.id, s.id]);
  const [f, setF] = useState({ kind: 'auto', text: '', late_min: '' });
  const [busy, setBusy] = useState(false);
  const add = async () => { setBusy(true); try { await api(`/api/lessons/${d.id}/jcomments`, { method: 'POST', body: { user_id: s.id, ...f } }); setF({ kind: 'auto', text: '', late_min: '' }); reload(true); } catch (e) { toast(e.message, BAD); } finally { setBusy(false); } };
  const del = async id => { try { await api(`/api/jcomments/${id}`, { method: 'DELETE' }); reload(true); } catch (e) { toast(e.message, BAD); } };
  return html`<${Modal} title=${`Шарҳ: ${s.name.replace(/ /g, '\u00A0')}\u00A0· ${ddmm(d.date)}`} onClose=${onClose}>
    ${loading ? html`<${Loading} inline />` : !data?.length ? html`<p class="muted">Ҳанӯз шарҳ нест.</p>` : html`<ul class="rows jcm">${data.map(c => html`<li class="rw" key=${c.id}><div class="grow">
      <span class="kicker"><span>${KIND_SHORT[c.kind] || c.kind}</span><span>${c.author}</span><span>${fDateTime(c.created_at)}</span></span>
      ${c.text && html`<p>${c.text}</p>`}${c.late_min != null && html`<p class="small muted">${`Дермонӣ: ${c.late_min} дақиқа`}</p>`}</div>
      <button class="tool" onClick=${() => del(c.id)} aria-label="Нест кардан" title="Нест кардан"><${Icon} n="trash" /></button></li>`)}</ul>`}
    <div class="form jcm-f">
      <div class="form2"><label class="f">Намуд<select class="i" value=${f.kind} onChange=${e => setF({ ...f, kind: e.target.value })}>${Object.entries(KIND).map(([k, t]) => html`<option value=${k}>${t}</option>`)}</select></label>
        <label class="f">Дақиқаи дермонӣ<input class="i" type="number" min="0" value=${f.late_min} onInput=${e => setF({ ...f, late_min: e.target.value })} /></label></div>
      <label class="f">Шарҳ<textarea class="i" rows="3" value=${f.text} onInput=${e => setF({ ...f, text: e.target.value })} placeholder="Масалан: бо падар гап задам"></textarea></label>
      <p class="hint"><${Icon} n="lock" s=${16} /> Шарҳҳоро танҳо устод мебинад.</p>
      <div class="ask-b"><button class="btn" onClick=${onClose}>Пӯшидан</button><button class="btn p" disabled=${busy} onClick=${add}>Илова кун</button></div>
    </div>
  <//>`;
}

// ───── Маълумоти шогирд: телефонҳо ва қайдҳо ─────
function InfoCard({ s, gid, onNote, onClose }) {
  const [pa, setPa] = useState(false);
  const [f, setF] = useState({ ...s.info });
  const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); try { await api(`/api/students/${s.id}/info`, { method: 'PUT', body: f }); toast('Захира шуд.', { tone: 'ok' }); onClose(); } catch (e) { toast(e.message, BAD); } finally { setBusy(false); } };
  const F = (k, t, type = 'text') => html`<label class="f">${t}<input class="i" type=${type} value=${f[k]} onInput=${e => setF({ ...f, [k]: e.target.value })} /></label>`;
  return html`<${Modal} title=${s.name} onClose=${onClose}>
    <div class="jinf">${s.weeks.map(w => html`<div><b class="tnum">${w.percent == null ? '–' : w.percent + '%'}</b><small>${`Ҳафтаи ${w.week}`}</small></div>`)}<div class="ov"><b class="tnum">${s.overall == null ? '–' : s.overall + '%'}</b><small>Миёна</small></div></div>
    <div class="form">
      <div class="jinf-a"><button class="lnk" onClick=${onNote}><${Icon} n="mail" /><span>Паём ба волидон</span></button><button class="lnk" onClick=${() => setPa(true)}><${Icon} n="family" /><span>Ҳисоби волидон</span></button><a class="lnk" href=${`#/cert/${gid}/${s.id}`}><${Icon} n="award" /><span>Шаҳодатнома</span></a></div>
      <div class="form2">${F('father_name', 'Номи падар')}${F('father_phone', 'Телефони падар', 'tel')}${F('mother_name', 'Номи модар')}${F('mother_phone', 'Телефони модар', 'tel')}${F('phone', 'Телефони шогирд', 'tel')}</div>
      <label class="f">Қайдҳо<textarea class="i" rows="3" value=${f.notes} onInput=${e => setF({ ...f, notes: e.target.value })}></textarea></label>
      <p class="hint"><${Icon} n="lock" s=${16} /> Ин маълумотро танҳо устод мебинад — шогирд намебинад.</p>
      <div class="ask-b"><button class="btn" onClick=${onClose}>Бекор</button><button class="btn p" disabled=${busy} onClick=${save}>Захира кун</button></div>
    </div>
    ${pa && html`<${ParentAccount} s=${s} onClose=${() => setPa(false)} />`}
  <//>`;
}

// ───── Устод: журнали ҳамаи гурӯҳҳо — гурӯҳро аз боло интихоб кунед ─────
export function TeacherJournals() {
  const [{ data, loading, error }, reload] = useLoad(() => api('/api/groups'));
  const [gid, setGid] = useState(() => store.get('journalGroup'));
  if (loading) return html`<${Loading} />`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  if (!data.length) return html`<div class="page"><header class="ph"><h1>Журнал</h1></header><${Empty} title="Ҳанӯз гурӯҳ нест" icon="journal">Аввал гурӯҳ созед.<div><a class="btn p" href="#/groups">Гурӯҳҳо</a></div><//></div>`;
  const cur = data.find(g => g.id === gid) || data[0];
  const pick = id => { setGid(id); store.set('journalGroup', id); };
  return html`<div class="page jall">
    <header class="ph"><h1>Журнал</h1></header>
    <nav class="seg jgs" role="tablist" aria-label="Гурӯҳҳо">${data.map(g => html`<button role="tab" ref=${g.id === cur.id ? intoView : null} aria-selected=${g.id === cur.id ? 'true' : 'false'} class=${g.id === cur.id ? 'on' : ''} onClick=${() => pick(g.id)} key=${g.id}>${g.name}<small>${`${g.students} шогирд`}</small></button>`)}</nav>
    <${Journal} key=${cur.id} gid=${cur.id} />
  </div>`;
}
