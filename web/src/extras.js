// Иловаҳо: паём ба волидон, шаҳодатнома, беҳтаринҳои ҳафта, фикри шогирд дар бораи дарс
import { html, useState, useEffect, api, useLoad, useEvents, Loading, ErrorBox, Modal, toast, fDate } from './lib.js';
import { getLang } from './i18n.js';
// Матни шаҳодатнома бо забони интихобшуда
const CERT = {
  tg: { title: 'ШАҲОДАТНОМА', sub: 'Маркази таълимии ilmspace.tj', given: 'Ин шаҳодатнома дода мешавад ба', good: 'барои иштирок ва натиҷаи хуб дар курси', plain: 'барои иштирок дар курси', course: 'Барномасозӣ бо забони C++', group: 'гурӯҳи', weeks: n => `${n} ҳафтаи омӯзиш`, res: 'Натиҷаи умумӣ', grade: 'Баҳо', wk: 'Ҳафтаҳо', teacher: 'Устод', date: 'Сана', g: ['Аъло', 'Хуб', 'Қаноатбахш', 'Иштирок'] },
  ru: { title: 'СЕРТИФИКАТ', sub: 'Учебный центр ilmspace.tj', given: 'Настоящий сертификат выдан', good: 'за участие и хорошие результаты в курсе', plain: 'за участие в курсе', course: 'Программирование на языке C++', group: 'группа', weeks: n => `${n} нед. обучения`, res: 'Общий результат', grade: 'Оценка', wk: 'Недели', teacher: 'Учитель', date: 'Дата', g: ['Отлично', 'Хорошо', 'Удовлетворительно', 'Участие'] },
  en: { title: 'CERTIFICATE', sub: 'ilmspace.tj learning centre', given: 'This certificate is awarded to', good: 'for participation and good results in the course', plain: 'for participation in the course', course: 'Programming in C++', group: 'group', weeks: n => `${n} weeks of study`, res: 'Overall result', grade: 'Grade', wk: 'Weeks', teacher: 'Teacher', date: 'Date', g: ['Excellent', 'Good', 'Satisfactory', 'Participation'] },
};
const gradeIdx = p => p == null ? null : p >= 85 ? 0 : p >= 70 ? 1 : p >= 50 ? 2 : 3;

const WD = { tg: ['Яш', 'Дш', 'Сш', 'Чш', 'Пш', 'Ҷм', 'Шб'], ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'] };
const wdOf = (date, l) => WD[l][new Date(date + 'T12:00:00Z').getUTCDay()];
const todayStr = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
export const gradeOf = p => p == null ? null : p >= 85 ? ['Аъло', 'Отлично', 'gold'] : p >= 70 ? ['Хуб', 'Хорошо', 'silver'] : p >= 50 ? ['Қаноатбахш', 'Удовлетворительно', 'bronze'] : ['Иштирок', 'Участие', 'plain'];

// ───── Паём ба волидон ─────
function composeNote(d, lang, to) {
  const R = lang === 'ru';
  const past = d.days.filter(x => x.date <= todayStr());
  const pres = past.filter(x => x.att === 'present' || x.att === 'late').length;
  const abs = past.filter(x => x.att === 'absent').length, late = past.filter(x => x.att === 'late').length;
  const sc = past.filter(x => x.score != null).map(x => `${wdOf(x.date, R ? 'ru' : 'tg')} ${x.score}`).join(' · ');
  const notes = past.flatMap(x => x.comments.map(c => `${wdOf(x.date, R ? 'ru' : 'tg')}: ${c.text || (c.kind === 'late' ? (R ? `опоздал${c.late_min ? ' на ' + c.late_min + ' мин' : ''}` : `дер омад${c.late_min ? ' (' + c.late_min + ' дақ.)' : ''}`) : c.kind === 'absent' ? (R ? 'отсутствовал' : 'ғоиб буд') : '')}`.trim())).filter(t => !/:\s*$/.test(t));
  const p = d.percent;
  const verdict = p == null ? '' : R
    ? (p >= 85 ? 'Отлично учится — молодец! 👏' : p >= 70 ? 'Хорошо работает на уроках.' : p >= 50 ? 'Может лучше — пусть больше занимается дома.' : 'Нужна ваша помощь — пожалуйста, свяжитесь с учителем.')
    : (p >= 85 ? 'Хеле хуб мехонад — офарин! 👏' : p >= 70 ? 'Дар дарсҳо хуб кор мекунад.' : p >= 50 ? 'Метавонад беҳтар кунад — бигзор дар хона бештар машқ кунад.' : 'Ба ёрии шумо ниёз дорад — лутфан бо устод тамос гиред.');
  const hi = to ? (R ? `Здравствуйте, ${to}!` : `Ассалому алейкум, ${to}!`) : (R ? 'Здравствуйте, уважаемые родители!' : 'Ассалому алейкум, волидайни муҳтарам!');
  const L = R ? [
    hi, '',
    `Отчёт за ${d.week}-ю неделю — ${d.student.name} (${d.group}), ILMSPACE CodeLab:`,
    `📅 Посещаемость: ${pres} из ${past.length} дн.${abs ? `, пропуски: ${abs}` : ''}${late ? `, опоздания: ${late}` : ''}`,
    sc && `⭐ Баллы (0–5): ${sc}`,
    p != null && `📈 Итог недели: ${p}%${d.overall != null ? ` · средний за курс: ${d.overall}%` : ''}`,
    d.solved > 0 && `✅ За неделю решено задач: ${d.solved}`,
    notes.length && `📝 Заметки: ${notes.join('; ')}`,
    verdict && '', verdict, '',
    `С уважением, учитель ${d.teacher}`,
  ] : [
    hi, '',
    `Ҳисоботи ҳафтаи ${d.week} — ${d.student.name} (${d.group}), ILMSPACE CodeLab:`,
    `📅 Ҳозирӣ: ${pres} аз ${past.length} рӯз${abs ? `, ғоибӣ: ${abs}` : ''}${late ? `, дермонӣ: ${late}` : ''}`,
    sc && `⭐ Холҳо (0–5): ${sc}`,
    p != null && `📈 Натиҷаи ҳафта: ${p}%${d.overall != null ? ` · миёнаи курс: ${d.overall}%` : ''}`,
    d.solved > 0 && `✅ Дар ин ҳафта ${d.solved} масъала ҳал кард`,
    notes.length && `📝 Қайдҳо: ${notes.join('; ')}`,
    verdict && '', verdict, '',
    `Бо эҳтиром, устод ${d.teacher}`,
  ];
  return L.filter(x => x !== false && x != null && x !== 0).join('\n').replace(/\n{3,}/g, '\n\n');
}
const waPhone = p => { let d = String(p || '').replace(/\D/g, ''); if (d.length === 9) d = '992' + d; return d.length >= 10 ? d : ''; };

export function ParentNote({ gid, s, onClose }) {
  const [week, setWeek] = useState(null);
  const [{ data, loading, error }, reload] = useLoad(() => api(`/api/groups/${gid}/parent-note/${s.id}${week ? '?week=' + week : ''}`), [gid, s.id, week]);
  const [lang, setLang] = useState('tg');
  const [who, setWho] = useState('father');
  const [text, setText] = useState('');
  const info = data?.info || {};
  const to = who === 'father' ? info.father_name : who === 'mother' ? info.mother_name : '';
  const phone = who === 'father' ? info.father_phone : who === 'mother' ? info.mother_phone : '';
  useEffect(() => { if (data) setText(composeNote(data, lang, to)); }, [data, lang, who]);
  const copy = async () => { try { await navigator.clipboard.writeText(text); toast('✓ Матн нусха шуд — дар WhatsApp ё Telegram гузоред (paste).'); } catch { toast('Нусха нашуд — матнро интихоб карда, худатон нусха кунед.'); } };
  const wa = waPhone(phone);
  return html`<${Modal} title=${'📩 Паём ба волидон — ' + s.name} onClose=${onClose} wide>
    ${loading && !data ? html`<${Loading} />` : error && !data ? html`<${ErrorBox} error=${error} retry=${reload} />` : html`<div class="pnote">
      <div class="pn-opts">
        <label class="f">Ҳафта<select class="i" value=${data.week} onChange=${e => setWeek(Number(e.target.value))}>${Array.from({ length: data.weeks }, (_, i) => html`<option value=${i + 1}>Ҳафтаи ${i + 1}</option>`)}</select></label>
        <div class="f"><span>Ба кӣ</span><div class="seg">${[['father', '👨 Падар'], ['mother', '👩 Модар'], ['both', '👪 Волидон']].map(([k, t]) => html`<button class=${who === k ? 'on' : ''} onClick=${() => setWho(k)}>${t}</button>`)}</div></div>
        <div class="f"><span>Забони паём</span><div class="seg" data-noi18n>${[['tg', 'Тоҷикӣ'], ['ru', 'Русский']].map(([k, t]) => html`<button class=${lang === k ? 'on' : ''} onClick=${() => setLang(k)}>${t}</button>`)}</div></div>
      </div>
      <div class="pn-phone">${phone ? html`📞 <b>${phone}</b>${to ? ` · ${to}` : ''}` : html`<span class="muted">Рақами телефон нест — дар журнал номи шогирдро пахш карда, рақами падар/модарро нависед.</span>`}</div>
      <div class="pn-bubble"><textarea class="i" rows="12" value=${text} onInput=${e => setText(e.target.value)} aria-label="Матни паём" data-noi18n></textarea></div>
      <div class="pn-btns">
        <button class="btn p lg" onClick=${copy}>📋 Нусха бардор</button>
        <a class=${'btn lg wa' + (wa ? '' : ' disabled')} href=${wa ? `https://wa.me/${wa}?text=${encodeURIComponent(text)}` : undefined} target="_blank" rel="noopener" aria-disabled=${!wa}>WhatsApp</a>
        <a class="btn lg tg" href=${`https://t.me/share/url?url=${encodeURIComponent('https://ilmspace.tj')}&text=${encodeURIComponent(text)}`} target="_blank" rel="noopener">Telegram</a>
      </div>
      <div class="small muted">Матнро пеш аз фиристодан иваз кардан мумкин аст. Шарҳҳои шумо (ғоибӣ, дермонӣ) худкор ба паём дохил мешаванд.</div>
    </div>`}
  <//>`;
}

// ───── Беҳтаринҳои ҳафта ─────
export function Podium({ data }) {
  const wi = (() => { let k = -1; data.weeks.forEach((w, i) => { if (w.graded) k = i; }); return k; })();
  if (wi < 0) return null;
  const top = data.students.map(s => ({ s, p: s.weeks[wi].percent })).filter(x => x.p != null).sort((a, b) => b.p - a.p || a.s.name.localeCompare(b.s.name)).slice(0, 3);
  if (!top.length) return null;
  const order = top.length === 3 ? [top[1], top[0], top[2]] : top;
  const medal = x => ['🥇', '🥈', '🥉'][top.indexOf(x)];
  return html`<section class="podium" aria-label="Беҳтаринҳои ҳафта">
    <div class="pd-h"><span class="pd-cup">🏆</span><div><b>Беҳтаринҳои ҳафтаи ${data.weeks[wi].week}</b><div class="small">Офарин! Ҳафтаи оянда ҷои шумо низ дар ин ҷо бошад.</div></div></div>
    <div class="pd-row">${order.map(x => { const r = top.indexOf(x) + 1; return html`<div class=${'pd-place p' + r + (data.me && x.s.id === data.me ? ' me' : '')}>
      <div class="pd-medal">${medal(x)}</div><div class="pd-av">${x.s.name.trim().charAt(0).toUpperCase()}</div>
      <div class="pd-name">${x.s.name}${data.me && x.s.id === data.me ? html` <small>(шумо)</small>` : ''}</div>
      <div class="pd-pct">${x.p}%</div><div class="pd-step">${r}</div></div>`; })}</div>
  </section>`;
}

// ───── Шаҳодатнома (кабуди тира ва тиллоӣ) ─────
const GOLD = 'url(#cgold)';
const CertDefs = () => html`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <linearGradient id="cgold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FCE7A8"/><stop offset=".45" stop-color="#E0B44C"/><stop offset=".75" stop-color="#B8862B"/><stop offset="1" stop-color="#F2D27C"/></linearGradient>
  <linearGradient id="cnavy" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0A2A6B"/><stop offset=".6" stop-color="#0B3A9C"/><stop offset="1" stop-color="#0A2458"/></linearGradient>
  <linearGradient id="cblue" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1E5BD8"/><stop offset="1" stop-color="#0A2A6B"/></linearGradient>
</defs></svg>`;
// Шохаи барги ғор (тиллоӣ); flip — барои тарафи рост
const Laurel = ({ flip, cls }) => html`<svg class=${cls} viewBox="0 0 60 120" style=${flip ? 'transform:scaleX(-1)' : ''} aria-hidden="true">
  <path d="M44 116 C20 96 10 64 22 8" fill="none" stroke=${GOLD} stroke-width="3" stroke-linecap="round"/>
  ${[[30, 104, -38], [22, 90, -30], [16, 75, -22], [13, 60, -14], [13, 45, -6], [16, 31, 4], [21, 18, 14]].map(([x, y, r]) => html`
    <ellipse cx=${x - 8} cy=${y} rx="9" ry="4.2" transform=${`rotate(${r - 25} ${x - 8} ${y})`} fill=${GOLD}/>
    <ellipse cx=${x + 6} cy=${y - 5} rx="8.5" ry="4" transform=${`rotate(${r + 35} ${x + 6} ${y - 5})`} fill=${GOLD}/>`)}
</svg>`;
const Medal = () => html`<svg class="cx-medal" viewBox="0 0 200 230" aria-hidden="true">
  <path d="M62 120 L40 226 L66 206 L82 230 L100 132 Z" fill="url(#cblue)"/><path d="M138 120 L160 226 L134 206 L118 230 L100 132 Z" fill="url(#cblue)"/>
  <polygon points=${Array.from({ length: 48 }, (_, i) => { const a = (i * Math.PI) / 24, r = i % 2 ? 78 : 88; return `${100 + r * Math.cos(a)},${92 + r * Math.sin(a)}`; }).join(' ')} fill=${GOLD}/>
  <circle cx="100" cy="92" r="66" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2"/>
  <circle cx="100" cy="92" r="60" fill=${GOLD} stroke="#A9781F" stroke-width="1.5"/>
  <text x="100" y="70" text-anchor="middle" font-size="13" fill="#0A2A6B">★ ★ ★</text>
  <text x="100" y="92" text-anchor="middle" font-size="17" font-weight="900" fill="#0A2A6B" font-family="Inter,Arial">ILMSPACE</text>
  <text x="100" y="112" text-anchor="middle" font-size="15" font-weight="800" fill="#0A2A6B" font-family="Inter,Arial">CodeLab</text>
  <text x="100" y="132" text-anchor="middle" font-size="13" fill="#0A2A6B">★ ★ ★</text>
</svg>`;
const Swoosh = () => html`<svg class="cx-bg" viewBox="0 0 297 210" preserveAspectRatio="none" aria-hidden="true">
  <path d="M0 0 H66 C44 4 23 17 12 37 C7 46 3 55 0 64 Z" fill="url(#cnavy)"/>
  <path d="M0 72 C8 46 28 18 72 2" fill="none" stroke=${GOLD} stroke-width="2"/>
  <path d="M0 80 C10 52 34 22 80 4" fill="none" stroke=${GOLD} stroke-width=".7" opacity=".8"/>
  <path d="M297 210 H231 C253 206 274 193 285 173 C290 164 294 155 297 146 Z" fill="url(#cnavy)"/>
  <path d="M297 138 C289 164 269 192 225 208" fill="none" stroke=${GOLD} stroke-width="2"/>
  <path d="M297 130 C287 158 263 188 217 210" fill="none" stroke=${GOLD} stroke-width=".7" opacity=".8"/>
</svg>`;
const Ico = { chart: html`<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="13" width="4" height="8" rx="1" fill=${GOLD}/><rect x="10" y="8" width="4" height="13" rx="1" fill=${GOLD}/><rect x="17" y="3" width="4" height="18" rx="1" fill=${GOLD}/></svg>`,
  cal: html`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#C99A3B" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M7 14h2M11 14h2M15 14h2M7 17h2M11 17h2" stroke-linecap="round"/></svg>`,
  cap: html`<svg viewBox="0 0 64 40" aria-hidden="true"><path d="M32 2 L62 14 L32 26 L2 14 Z" fill=${GOLD}/><path d="M14 20 V30 C20 37 44 37 50 30 V20 L32 28 Z" fill=${GOLD}/><path d="M58 15 V30" stroke="#E0B44C" stroke-width="2.5"/></svg>` };

// Хурд кардани сурат (мӯҳр/имзо) то 520px пеш аз фиристодан
function shrink(file, max = 520) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onerror = rej; r.onload = () => { const im = new Image(); im.onerror = rej; im.onload = () => {
    const k = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/png')); }; im.src = r.result; }; r.readAsDataURL(file); });
}

export function CertificatePage({ gid, uid, me }) {
  const [{ data, loading, error }, reload] = useLoad(() => gid ? Promise.all([api(`/api/groups/${gid}/journal`), api('/api/teacher/cert')]) : api('/api/my/journal').then(d => [d, d.cert || {}]), [gid]);
  const [names, setNames] = useState({});
  const [busy, setBusy] = useState(false);
  if (loading) return html`<${Loading} />`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const [j, cs] = data;
  const T = !!gid;
  const list = j.students.filter(s => T ? (!uid || s.id === Number(uid)) : s.id === j.me);
  const teacher = cs.teacher || (T ? me.name : j.teacher || '');
  const date = fDate(new Date().toISOString());
  const C = CERT[getLang()] || CERT.tg;
  const nameOf = s => T ? (cs.names?.[s.id] || s.name) : (cs.name || s.name);
  const save = async body => { setBusy(true); try { await api('/api/teacher/cert', { method: 'PUT', body }); toast('✓ Захира шуд.'); setNames({}); reload(true); } catch (e) { toast(e.message); } finally { setBusy(false); } };
  const upload = k => async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { await save({ [k]: await shrink(f) }); } catch { toast('Суратро хондан нашуд.'); } };
  const changed = Object.keys(names).length;
  return html`<div class="page certpage">
    <${CertDefs} />
    <div class="noprint cert-bar">
      <a href=${T ? `#/g/${gid}?tab=journal` : '#/journal'}>← Ба журнал</a>
      <div class="spacer"></div>
      <span class="muted small">${list.length} шаҳодатнома · барои PDF дар равзанаи чоп «Сохранить как PDF»-ро интихоб кунед</span>
      <button class="btn p lg" onClick=${() => print()}>🖨️ Чоп / PDF</button>
    </div>
    ${T && html`<div class="noprint card cert-tools">
      <div class="ct-item"><b>✎ Ном</b><span class="small muted">Номи шогирд ва номи устодро рост дар шаҳодатнома пахш карда, иваз кунед.</span>
        <button class="btn p" disabled=${!changed || busy} onClick=${() => save({ names })}>💾 Номҳоро захира кун${changed ? ` (${changed})` : ''}</button></div>
      <div class="ct-item"><b>🔏 Мӯҳри марказ</b><span class="small muted">Сурати мӯҳр (PNG, беҳтараш бо заминаи шаффоф)</span>
        <div class="row"><label class="btn">📤 Бор кун<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange=${upload('stamp')} /></label>${cs.stamp && html`<button class="btn ghost" onClick=${() => save({ stamp: null })}>✕ Нест кун</button>`}</div></div>
      <div class="ct-item"><b>✍️ Имзо</b><span class="small muted">Имзоро дар коғази сафед кашед ва сурат гиред</span>
        <div class="row"><label class="btn">📤 Бор кун<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange=${upload('signature')} /></label>${cs.signature && html`<button class="btn ghost" onClick=${() => save({ signature: null })}>✕ Нест кун</button>`}</div></div>
      <div class="ct-item"><b>👤 Номи устод дар шаҳодатнома</b>
        <div class="row"><input class="i" style="flex:1" value=${cs.teacher || ''} placeholder=${me.name} onChange=${e => save({ teacher: e.target.value })} /></div></div>
    </div>`}
    ${list.map(s => { const gi = gradeIdx(s.overall); const pw = s.weeks.filter(w => w.percent != null); return html`<article class="cx" data-noi18n>
      <${Swoosh} />
      <div class="cx-ribbon" aria-hidden="true"><${Laurel} cls="cr-l1" /><${Laurel} cls="cr-l2" flip /><b>${'</>'}</b></div>
      <div class="cx-in">
        <div class="cx-brand"><span class="cx-logo"><svg viewBox="0 0 64 64"><path d="M12 22 L32 8 L52 22" fill="none" stroke="#0B4BD6" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><rect x="12" y="26" width="40" height="30" rx="7" fill="none" stroke="#0B4BD6" stroke-width="5"/><text x="32" y="48" text-anchor="middle" font-size="14" font-weight="900" fill="#0B4BD6" font-family="Inter,Arial">ILM</text></svg></span>
          <span class="cx-bar"></span><div><div class="cx-bn">ILMSPACE <b>CodeLab</b></div><div class="cx-bs">${cs.center || C.sub}</div></div></div>
        <div class="cx-titlerow"><${Laurel} cls="cx-lau" /><div class="cx-title">${C.title}</div><${Laurel} cls="cx-lau" flip /></div>
        <div class="cx-given"><i></i><span>${C.given}</span><i></i></div>
        <div class="cx-name" contenteditable=${T ? 'true' : 'false'} spellcheck="false" title=${T ? 'Пахш кунед ва номро иваз кунед' : ''}
          onInput=${e => setNames(n => ({ ...n, [s.id]: e.currentTarget.textContent }))}>${nameOf(s)}</div>
        <div class="cx-text">${gi != null && gi < 3 ? C.good : C.plain} <span class="cx-course">${C.course.replace('C++', '')}<b>C++</b></span></div>
        <div class="cx-group">${C.group} «${j.group.name}»${pw.length ? ` • ${C.weeks(pw.length)}` : ''}</div>
        <div class="cx-stats">
          <div class="cx-box">${Ico.chart}<div><b>${s.overall == null ? '–' : s.overall + '%'}</b><small>${C.res}</small></div></div>
          <div class="cx-grade"><${Laurel} cls="cg-l" /><div>${Ico.cap}<b>${gi == null ? '–' : C.g[gi]}</b><small>${C.grade}</small></div><${Laurel} cls="cg-l" flip /></div>
          <div class="cx-box">${Ico.cal}<div><b class=${pw.length > 1 ? 'sm' : ''}>${pw.map(w => w.percent + '%').join(' · ') || '–'}</b><small>${C.wk}</small></div></div>
        </div>
        <div class="cx-foot">
          <div class="cx-sig">${cs.signature ? html`<img class="cx-sigimg" src=${cs.signature} alt="" />` : html`<span class="cx-sigtxt"> </span>`}
            ${cs.stamp && html`<img class="cx-stamp" src=${cs.stamp} alt="" />`}<i></i><div>${C.teacher}: <b class="cx-tname" contenteditable=${T ? 'true' : 'false'} spellcheck="false" title=${T ? 'Пахш кунед ва номи устодро нависед' : ''}
              onBlur=${e => { const v = e.currentTarget.textContent.trim(); if (T && v && v !== teacher) save({ teacher: v }); }}
              onKeyDown=${e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}>${teacher}</b></div></div>
          <${Medal} />
          <div class="cx-sig"><span class="cx-sigtxt"> </span><i></i><div>${Ico.cal} ${C.date}: <b>${date}</b></div></div>
        </div>
      </div>
    </article>`; })}
    ${!list.length && html`<div class="card">Шогирд ёфт нашуд.</div>`}
  </div>`;
}

// ───── Фикри шогирд дар бораи дарс ─────
const MOODS = [[3, '😀', 'Фаҳмо буд'], [2, '😐', 'Каме мушкил'], [1, '😟', 'Нафаҳмидам']];
export function FeedbackCard({ lesson, onDone }) {
  const [mood, setMood] = useState(lesson.feedback?.mood || null);
  const [text, setText] = useState(lesson.feedback?.text || '');
  const [sent, setSent] = useState(!!lesson.feedback);
  const [busy, setBusy] = useState(false);
  const send = async m => { setBusy(true); try { await api(`/api/lessons/${lesson.id}/feedback`, { method: 'POST', body: { mood: m ?? mood, text } }); setSent(true); toast('✓ Ташаккур! Фикри шумо ба устод расид.'); onDone && onDone(); } catch (e) { toast(e.message); } finally { setBusy(false); } };
  if (sent) return html`<div class="card fbcard done"><span class="fb-big">${MOODS.find(m => m[0] === mood)?.[1] || '✓'}</span><div><b>Ташаккур! Фикри шумо ба устод расид.</b><div class="small muted">Агар хоҳед, иваз кунед.</div></div><button class="btn sm" onClick=${() => setSent(false)}>Иваз кун</button></div>`;
  return html`<div class="card fbcard">
    <div class="fb-q"><b>Дарси имрӯз чӣ тавр буд?</b><div class="small muted">Ҷавоби шуморо танҳо устод мебинад. Ин ба ӯ кӯмак мекунад, ки дарсро беҳтар кунад.</div></div>
    <div class="fb-moods">${MOODS.map(([m, e, t]) => html`<button class=${'fb-m' + (mood === m ? ' on' : '')} onClick=${() => setMood(m)} aria-pressed=${mood === m}><span>${e}</span><small>${t}</small></button>`)}</div>
    ${mood && html`<div class="fb-more"><input class="i" placeholder="Агар хоҳед, нависед: чӣ мушкил буд? (ихтиёрӣ)" value=${text} onInput=${e => setText(e.target.value)} maxlength="500" />
      <button class="btn p" disabled=${busy} onClick=${() => send()}>Фирист</button></div>`}
  </div>`;
}
export function FeedbackSummary({ lid }) {
  const [{ data }] = useLoad(() => api(`/api/lessons/${lid}/feedback`), [lid]);
  if (!data) return null;
  const pc = n => data.count ? Math.round((100 * n) / data.count) : 0;
  return html`<div class="card fbsum"><div class="kicker">💬 Фикри шогирдон дар бораи дарс</div>
    ${!data.count ? html`<div class="muted" style="margin-top:6px">Ҳанӯз касе фикр нагузоштааст. Шогирдон дар саҳифаи асосии худ 😀 😐 😟-ро интихоб мекунанд.</div>` : html`
    <div class="fbs-bars">${[[data.good, '😀', 'Фаҳмо буд', 'g'], [data.ok, '😐', 'Каме мушкил', 'y'], [data.bad, '😟', 'Нафаҳмидам', 'r']].map(([n, e, t, c]) => html`<div class="fbs-row"><span class="fbs-e">${e}</span><span class="fbs-t">${t}</span><div class=${'fbs-bar ' + c}><i style=${`width:${pc(n)}%`}></i></div><b>${n}</b></div>`)}</div>
    ${data.comments.length > 0 && html`<div class="fbs-com">${data.comments.map(c => html`<div class="fbs-c"><span>${MOODS.find(m => m[0] === c.mood)?.[1]}</span><div><b>${c.name}:</b> ${c.text}</div></div>`)}</div>`}`}
  </div>`;
}

// ───── Роҳнамои шогирд: чӣ тавр масъала ҳал кунам ─────
const GUIDE = [
  ['📖', 'Шартро хон', 'Дар боло навишта шудааст, ки барнома бояд чӣ кор кунад. «Вуруд» — ададҳое, ки барнома мехонад (cin). «Баромад» — он чи барнома бояд чоп кунад (cout).'],
  ['⌨️', 'Кодро навис', 'Дар қуттии сиёҳи «Барномаро ин ҷо нависед» коди C++-ро нависед. Код худаш захира мешавад — гум намешавад.'],
  ['▶', '«Иҷро кун» — худат санҷ', 'Код бо мисол иҷро мешавад ва шумо мебинед, ки чӣ чоп кард. Ин ҳанӯз баҳо нест — танҳо барои санҷиши худатон.'],
  ['✓', '«Фирист» — баҳо гир', 'Система кодро бо ҳамаи тестҳо месанҷад. Сабз «Қабул шуд» — дуруст! Сурх — хато: бинед кадом тест ва чӣ интизор буд, ислоҳ карда, боз фиристед.'],
];
const WORDS = [
  ['Вуруд', 'чӣ ба барнома дода мешавад (бо cin хонед)'], ['Баромад', 'чӣ барнома бояд чоп кунад (бо cout)'],
  ['Қабул шуд ✓', 'ҳамаи тестҳо гузаштанд — масъала ҳал шуд'], ['Ҷавоби нодуруст', 'барнома кор кард, вале ҷавоб дигар аст'],
  ['Хатои компилятсия', 'дар код хатои навиштан ҳаст (масалан, ; монда шуд)'], ['Вақт гузашт', 'барнома хеле суст аст ё давр бепоён аст'],
  ['Синфӣ', 'масъалаҳо барои дарс'], ['Хонагӣ', 'масъалаҳо барои хона'], ['Иловагӣ', 'масъалаҳои душвортар — барои қавӣ шудан'],
];
export function StudentGuide({ onClose }) {
  return html`<${Modal} title="Чӣ тавр масъала ҳал кунам?" onClose=${onClose} wide>
    <ol class="sguide">${GUIDE.map(([i, t, d], k) => html`<li><span class="sg-n">${k + 1}</span><span class="sg-i">${i}</span><div><b>${t}</b><p>${d}</p></div></li>`)}</ol>
    <details class="sg-words"><summary>📚 Калимаҳои нав — маънояшон чист?</summary>
      <dl>${WORDS.map(([w, d]) => html`<div><dt>${w}</dt><dd>${d}</dd></div>`)}</dl></details>
    <p class="muted" style="margin:10px 0">Мондед? Дар саҳифаи масъала «💡 Ишора»-ро кушоед ё ба устод муроҷиат кунед.</p>
    <button class="btn p lg" onClick=${onClose}>Фаҳмидам 👍</button>
  <//>`;
}
// Сатри қадамҳо дар болои масъала
export function StepStrip({ onHelp }) {
  return html`<div class="stepstrip" aria-label="Қадамҳо">
    ${[['📖', 'Шартро хон'], ['⌨️', 'Код навис'], ['▶', 'Иҷро кун'], ['✓', 'Фирист']].map(([i, t], k) => html`<span class="ss"><b>${k + 1}</b>${i} ${t}</span>${k < 3 ? html`<span class="ss-a" aria-hidden="true">→</span>` : ''}`)}
    <button class="ss-help" onClick=${onHelp}>❓ Ёрӣ</button>
  </div>`;
}

// ───── Коди якхела (нусхабардорӣ): устод як бор мебинад ва қарор медиҳад ─────
const CSTAT = { new: ['Нав — бинед', 'warn'], ok: ['✓ Мустақил', 'ok'], copied: ['⚠ Нусхабардорӣ', 'bad'] };
export function CopyPanel() {
  const [{ data }, reload] = useLoad(() => api('/api/teacher/copies?status=new'));
  useEvents(ev => { if (ev.type === 'copy') reload(true); });
  if (!data?.items?.length) return null;
  const exam = data.items.filter(x => x.exam).length;
  return html`<section class=${'card copypanel' + (exam ? ' exam' : '')}>
    <div class="row"><h2 style="margin:0">🕵️ Коди якхела</h2><span class=${'chip ' + (exam ? 'bad' : 'warn')}>${data.items.length} нав${exam ? ` · ${exam} дар имтиҳон` : ''}</span><div class="spacer"></div>
      <a class="btn p" href="#/copies">Бин ва қарор деҳ</a></div>
    <div class="small muted" style="margin:6px 0 10px">Программа масъаларо рад намекунад — шумо худатон як бор мебинед: мустақил ҳал карданд ё нусха бардоштанд.</div>
    ${data.items.slice(0, 3).map(x => html`<a class="cprow" href=${'#/copies?id=' + x.id}>${x.exam ? html`<span class="chip bad">🚨 Имтиҳон</span>` : ''}<b>${x.first.name}</b> ↔ <b>${x.second.name}</b><span class="muted small">· ${x.problem.title} · ${x.group?.name || ''}</span></a>`)}
  </section>`;
}
export function CopiesPage({ openId }) {
  const [tab, setTab] = useState('new');
  const [{ data, loading, error }, reload] = useLoad(() => api('/api/teacher/copies' + (tab === 'all' ? '' : '?status=' + tab)), [tab]);
  const [open, setOpen] = useState(openId ? Number(openId) : null);
  useEvents(ev => { if (ev.type === 'copy') reload(true); }, [tab]);
  if (loading && !data) return html`<${Loading} />`;
  if (error && !data) return html`<div class="page"><${ErrorBox} error=${error} retry=${reload} /></div>`;
  const c = data.counts;
  return html`<div class="page">
    <h1 style="margin:0 0 6px">🕵️ Коди якхела</h1>
    <p class="muted" style="margin:0 0 14px">Вақте ду шогирд коди якхела мефиристанд, программа <b>рад намекунад</b> — ин ҷо нишон медиҳад. Шумо кодҳоро паҳлуи ҳам мебинед ва як бор қарор медиҳед. Дар имтиҳон хабар фавран меояд (ва ба Telegram, агар пайваст бошад).</p>
    <div class="seg" style="margin-bottom:14px">${[['new', `Нав (${c.new})`], ['copied', `Нусхабардорӣ (${c.copied})`], ['ok', `Мустақил (${c.ok})`], ['all', 'Ҳама']].map(([k, t]) => html`<button class=${tab === k ? 'on' : ''} onClick=${() => setTab(k)}>${t}</button>`)}</div>
    ${!data.items.length ? html`<div class="card"><div class="muted">Ҳеҷ чиз нест. 👍</div></div>` : html`<div class="col" style="gap:10px">${data.items.map(x => html`<div class=${'card cpitem' + (x.exam ? ' exam' : '')}>
      <div class="row" style="gap:8px;align-items:center">
        ${x.exam && html`<span class="chip bad">🚨 Имтиҳон</span>`}<span class=${'chip ' + CSTAT[x.status][1]}>${CSTAT[x.status][0]}</span>
        <b style="font-size:17px">${x.first.name}</b><span class="muted">↔</span><b style="font-size:17px">${x.second.name}</b>
        <div class="spacer"></div><button class="btn p" onClick=${() => setOpen(x.id)}>Кодҳоро бин</button></div>
      <div class="small muted" style="margin-top:6px">📝 ${x.problem.title} · 👥 ${x.group?.name || ''} · ${x.kind === 'renamed' ? 'якхела, танҳо номҳо дигар' : 'айнан якхела'} · ${fDate(x.created_at)}</div>
    </div>`)}</div>`}
    ${open && html`<${CopyCompare} id=${open} onClose=${() => { setOpen(null); reload(true); }} />`}
  </div>`;
}
function CopyCompare({ id, onClose }) {
  const [{ data, loading, error }] = useLoad(() => api('/api/copies/' + id), [id]);
  const [busy, setBusy] = useState(false);
  const decide = async st => { setBusy(true); try { await api('/api/copies/' + id, { method: 'POST', body: { status: st } }); toast(st === 'copied' ? '⚠ Ҳамчун нусхабардорӣ қайд шуд.' : '✓ Ҳамчун мустақил қайд шуд.'); onClose(); } catch (e) { toast(e.message); } finally { setBusy(false); } };
  return html`<${Modal} title="Кодҳо паҳлуи ҳам" onClose=${onClose} wide>
    ${loading ? html`<${Loading} />` : error ? html`<${ErrorBox} error=${error} />` : html`<div>
      <div class="small muted" style="margin-bottom:10px">📝 <b>${data.problem.title}</b> · ${data.kind === 'renamed' ? 'Код якхела аст, танҳо номи тағйирёбандаҳо дигар.' : 'Код айнан якхела аст (фосила ва шарҳҳо ба ҳисоб гирифта намешаванд).'}</div>
      <div class="cmp2">${[data.first, data.second].map((u, i) => html`<div>
        <div class="cmp-h"><b>${i + 1}) ${u.name}</b><span class="small muted">${i === 0 ? 'аввал фиристод' : 'баъд фиристод'} · ${fDate(u.sub?.created_at)} ${u.sub?.created_at ? new Date(u.sub.created_at).toTimeString().slice(0, 5) : ''}</span></div>
        <pre class="cmp-code" data-noi18n>${u.code}</pre></div>`)}</div>
      <div class="row" style="margin-top:14px;gap:10px">
        <button class="btn lg" disabled=${busy} onClick=${() => decide('ok')}>✓ Мустақил ҳал карданд</button>
        <button class="btn lg danger" disabled=${busy} onClick=${() => decide('copied')}>⚠ Нусхабардорӣ</button>
        <div class="spacer"></div><span class="small muted">Хол худкор кам намешавад — шумо худатон дар журнал қарор медиҳед.</span></div>
    </div>`}
  <//>`;
}

// ───── Telegram-и устод ─────
function TgTokenForm({ done }) {
  const [v, setV] = useState(''); const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); try { const r = await api('/api/teacher/telegram/token', { method: 'PUT', body: { token: v } }); toast(`✅ Бот @${r.bot} кор мекунад.`); done(); } catch (e) { toast(e.message); } finally { setBusy(false); } };
  return html`<div class="tg-setup">
    <div class="tg-st"><b>1.</b> Токенеро, ки @BotFather дод, нусха кунед.</div>
    <div class="tg-st"><b>2.</b> Ба ин қуттӣ гузоред ва «Захира кун»-ро пахш кунед.</div>
    <input class="i mono" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="1234567890:AAE..." value=${v} onInput=${e => setV(e.target.value)} />
    <button class="btn p lg" disabled=${busy || v.trim().length < 30} onClick=${save}>💾 Захира кун</button>
  </div>`;
}

export function TelegramCard() {
  const [{ data }, reload] = useLoad(() => api('/api/teacher/telegram'));
  const [busy, setBusy] = useState(false);
  useEvents(ev => { if (ev.type === 'telegram') { reload(true); toast('✅ Telegram пайваст шуд.'); } });
  if (!data) return null;
  const link = async () => { setBusy(true); try { const r = await api('/api/teacher/telegram/link', { method: 'POST' }); window.open(r.url, '_blank'); } catch (e) { toast(e.message); } finally { setBusy(false); } };
  const test = async () => { try { await api('/api/teacher/telegram/test', { method: 'POST' }); toast('✓ Паёми санҷишӣ фиристода шуд — Telegram-ро бинед.'); } catch (e) { toast(e.message); } };
  const off = async () => { await api('/api/teacher/telegram', { method: 'DELETE' }); reload(true); };
  return html`<div class="card tgcard">
    <div class="row" style="align-items:center;gap:12px"><span class="tg-ico">✈️</span><div style="flex:1"><b style="font-size:17px">Хабарҳо ба Telegram</b>
      <div class="small muted">Дар имтиҳон агар шогирдон кодро нусха кунанд — хабар фавран ба Telegram-и шумо меояд.</div></div></div>
    <div style="margin-top:12px">${!data.on && data.canSetup ? html`<${TgTokenForm} done=${() => reload(true)} />` : !data.on ? html`<div class="notice">Telegram ҳанӯз дар сервер танзим нашудааст. Маъмур бояд дар Render тағйирёбандаи <b class="mono">TELEGRAM_BOT_TOKEN</b>-ро гузорад (боти нав аз @BotFather).</div>`
      : data.linked ? html`<div class="row" style="gap:8px"><span class="chip ok">✓ Пайваст аст${data.bot ? ` · @${data.bot}` : ''}</span><button class="btn" onClick=${test}>Паёми санҷишӣ</button><button class="btn ghost" onClick=${off}>Ҷудо кун</button></div>`
      : html`<button class="btn p lg" disabled=${busy} onClick=${link}>✈️ Telegram-ро пайваст кун</button><div class="small muted" style="margin-top:6px">Telegram кушода мешавад — дар он «Start»-ро пахш кунед. Тамом.</div>`}</div>
  </div>`;
}
