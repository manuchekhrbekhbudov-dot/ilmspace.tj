// Қисмҳои намоёни умумӣ (намуди пештара). Дар телефон — ҳамаи саҳифаҳо, дар компютер — танҳо саҳифаи ҳалли масъала.
import { html, useState, useEffect, useRef, fTime, lineDiff, serverNow, useTick } from './lib.js';

// ───── Ҳолатҳои санҷиш ─────
export const VERDICT = {
  AC: ['Ҷавоби дуруст', 'v-ok', '✓'],
  WA: ['Ҷавоби нодуруст', 'v-bad', '✗'],
  CE: ['Хатои компилятсия', 'v-warn', '⚠'],
  RE: ['Хатои вақти иҷро', 'v-bad', '✗'],
  TLE: ['Аз маҳдудияти вақт гузашт', 'v-bad', '⏱'],
  MLE: ['Аз маҳдудияти хотира гузашт', 'v-bad', '✗'],
  OLE: ['Баромади аз ҳад зиёд', 'v-bad', '✗'],
  SE: ['Хидмати санҷиш ҷавоб надод', 'v-se', '⚠'],
  queued: ['Дар навбат', 'v-info', '◷'],
  running: ['Санҷида мешавад', 'v-info', '◷'],
  OK: ['Иҷро шуд', 'v-ok', '✓'],
};
export function Verdict({ v, extra }) {
  const [t, c, i] = VERDICT[v] || [v, 'v-none', ''];
  return html`<span class=${'v ' + c}>${i} ${t}${extra ? html` · ${extra}` : ''}</span>`;
}

// ───── Компонентҳои умумӣ ─────
export function Loading({ text = 'Бор мешавад…' }) {
  // Агар дер шавад (сервер хоб буд ё нав мешавад), фаҳмонем ва тугмаи «аз нав бор кун» нишон диҳем
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 8000); return () => clearTimeout(t); }, []);
  return html`<div class="loading"><span class="spin"></span> ${text}
    ${slow && html`<div class="slowload">Сервер дер ҷавоб медиҳад. Агар сайт муддате кушода набуд, сервер то 1 дақиқа «бедор» мешавад.
      <div><button class="btn sm" onClick=${() => location.reload()}>Саҳифаро аз нав бор кун</button></div></div>`}</div>`;
}
export function Empty({ title, children }) {
  return html`<div class="empty"><h3>${title}</h3><div>${children}</div></div>`;
}
export function ErrorBox({ error, retry }) {
  const off = error?.data?.offline;
  // Рӯз/масъалаи ҳанӯз пӯшида — ин хато нест: карти оддии «🔒» нишон медиҳем
  if (error?.status === 403 && /пӯшида|кушода нашудааст/.test(error.message || '')) return html`<div class="lockcard" data-testid="locked-day">
    <div class="lk-ico" aria-hidden="true">🔒</div><h1>Ҳанӯз пӯшида аст</h1>
    <p class="muted">${error.message}</p>
    <a class="btn p lg" href="#/course">← Ба нақшаи курс</a></div>`;
  // Шогирди нав, ки ҳанӯз дар гурӯҳ нест — ин ҳам хато нест, балки қадами навбатӣ
  if (error?.status === 404 && /ҳанӯз дар гурӯҳ нестед/.test(error.message || '')) return html`<div class="lockcard" data-testid="no-group">
    <div class="lk-ico" aria-hidden="true">👥</div><h1>Аввал ба гурӯҳ ҳамроҳ шавед</h1>
    <p class="muted">Рамзи даъватро аз устод гиред ва дар саҳифаи асосӣ нависед. Агар аллакай навишта бошед — тасдиқи устодро интизор шавед.</p>
    <a class="btn p lg" href="#/">🏠 Ба саҳифаи асосӣ</a></div>`;
  return html`<div class=${'notice ' + (off ? 'warn' : 'bad')} role="alert">
    <b>${off ? 'Интернет нест' : 'Хато'}</b>: ${error?.message || String(error)}
    ${retry && html` <button class="btn sm" onClick=${retry}>Дубора кӯшиш кун</button>`}
  </div>`;
}
export function Modal({ title, onClose, wide, children }) {
  useEffect(() => { const k = e => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  return html`<div class="modal-bg" onClick=${e => e.target === e.currentTarget && onClose()}>
    <div class=${'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label=${title}>
      <div class="modal-h"><h2>${title}</h2><div class="spacer"></div><button class="btn ghost icon-btn" onClick=${onClose} aria-label="Пӯшидан">✕</button></div>
      ${children}
    </div></div>`;
}
// Код бо рақами сатр, шарҳҳо ва интихоби сатр
export function CodeView({ code, comments = [], onLine, marks = {}, start = 1, selected }) {
  const lines = code.split('\n');
  return html`<div class="codeview">${lines.map((t, i) => {
    const n = i + start; const cs = comments.filter(c => c.line === n);
    const cls = 'ln' + (onLine ? ' click' : '') + (cs.length ? ' cm' : '') + (marks[n] ? ' ' + marks[n] : '') + (selected && n >= selected[0] && n <= selected[1] ? ' sel' : '');
    return html`<div key=${n}>
      <div class=${cls} onClick=${onLine ? () => onLine(n) : undefined} title=${onLine ? 'Ба ин сатр шарҳ гузор' : undefined}><span>${n}</span><span>${t || ' '}</span></div>
      ${cs.map(c => html`<div class="cmt"><b>${c.author}</b> <span class="muted small">· сатри ${c.line} · ${fTime(c.created_at)}</span><div>${c.text}</div></div>`)}
    </div>`;
  })}</div>`;
}
export function DiffView({ a, b }) {
  const d = lineDiff(a, b);
  const changed = d.filter(x => x.k !== 'same').length;
  return html`<div>
    <div class="muted small" style="margin-bottom:6px">${changed ? `${changed} сатр тағйир ёфт (− хориҷ, + илова)` : 'Код якхела аст'}</div>
    <div class="codeview">${d.map((x, i) => html`<div class=${'ln ' + x.k} key=${i}><span>${x.k === 'add' ? '+' : x.k === 'del' ? '−' : x.b}</span><span>${x.t || ' '}</span></div>`)}</div>
  </div>`;
}
const pad2 = n => String(n).padStart(2, '0');
/** Таймери калон: соат : дақиқа : сония то вақти `to` */
export function Countdown({ to, label, onEnd, size = 'big', note }) {
  useTick(1000);
  const ended = useRef(false);
  const left = Math.max(0, Date.parse(to) - serverNow());
  useEffect(() => { if (left <= 0 && !ended.current) { ended.current = true; onEnd && setTimeout(onEnd, 400); } if (left > 0) ended.current = false; }, [left <= 0]);
  const s = Math.floor(left / 1000), hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  const tone = left <= 120000 ? ' danger' : left <= 600000 ? ' warn' : '';
  return html`<div class=${'cdown ' + size + tone} role="timer" aria-live="off" aria-label=${`${label || ''} ${hh} соат ${mm} дақиқа ${ss} сония`}>
    ${label && html`<div class="cd-l">${label}</div>`}
    <div class="cd-d"><span class="cd-u"><b>${pad2(hh)}</b><small>соат</small></span><i>:</i><span class="cd-u"><b>${pad2(mm)}</b><small>дақиқа</small></span><i>:</i><span class="cd-u"><b>${pad2(ss)}</b><small>сония</small></span></div>
    ${note && html`<div class="cd-n">${note}</div>`}
  </div>`;
}
