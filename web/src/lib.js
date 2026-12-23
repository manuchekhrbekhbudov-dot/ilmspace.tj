import { h, render } from 'preact';
import { getLang } from './i18n.js';
import { useState, useEffect, useRef, useCallback } from 'preact/hooks';
import htm from 'htm';
export const html = htm.bind(h);
export { h, render, useState, useEffect, useRef, useCallback };

// ───── API ─────
export class ApiError extends Error {
  constructor(status, data) { super(data?.error || `Хато ${status}`); this.status = status; this.data = data; }
}
// ───── Версияи барнома ─────
// Сервер ба index.html <meta name="build"> мегузорад ва ба ҳар ҷавоби API сарлавҳаи X-Build.
// Агар сервер нав шуда бошад, саҳифа худаш аз нав бор мешавад (коди навишташуда дар дастгоҳ нигоҳ дошта шудааст).
export const BUILD = (typeof document !== 'undefined' && document.querySelector('meta[name=build]')?.content) || '';
export function newVersion(b) {
  if (!BUILD || BUILD === 'dev' || !b || b === 'dev' || b === BUILD || window.__codelabReloading) return;
  window.__codelabReloading = true; // посбони имтиҳон инро вайронкунӣ ҳисоб намекунад
  setTimeout(() => location.reload(), 400 + Math.random() * 3000); // на ҳама дар як лаҳза
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Тугма дар интернети суст ду бор пахш шавад — дархости дуюм фиристода намешавад (вагарна, масалан, ду гурӯҳи якхела сохта мешавад)
const sending = new Map();
export function api(path, opts = {}) {
  if (!opts.method || opts.method === 'GET') return request(path, opts);
  const key = `${opts.method} ${path} ${opts.body === undefined ? '' : JSON.stringify(opts.body)}`;
  if (!sending.has(key)) sending.set(key, request(path, opts).finally(() => sending.delete(key)));
  return sending.get(key);
}
// Хатое, ки ягон тугма онро худаш нишон надод: паём бароварда мешавад — тугма ҳеҷ гоҳ «хомӯш» намемонад
let lastSilent = '', lastSilentAt = 0;
addEventListener('unhandledrejection', e => {
  if (!(e.reason instanceof ApiError)) return;
  e.preventDefault();
  if (e.reason.message === lastSilent && Date.now() - lastSilentAt < 8000) return;
  lastSilent = e.reason.message; lastSilentAt = Date.now();
  toast(lastSilent);
});
async function request(path, opts) {
  const { method = 'GET', body } = opts;
  const get = method === 'GET';
  // GET: агар сервер 20 сония ҷавоб надиҳад ё дар ҳоли навсозӣ бошад (502/503/504), то 2 бор такрор мекунем
  const limit = opts.timeout ?? (get ? 20000 : 0);
  for (let attempt = 0; ; attempt++) {
    const ctl = new AbortController();
    const timer = limit ? setTimeout(() => ctl.abort(), limit) : null;
    let res;
    try {
      res = await fetch(path, { method, credentials: 'same-origin', signal: ctl.signal, headers: { 'X-Lang': getLang(), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    } catch (e) {
      clearTimeout(timer);
      if (get && attempt < 2 && navigator.onLine !== false) { await sleep(1500 * (attempt + 1)); continue; }
      throw new ApiError(0, ctl.signal.aborted
        ? { error: 'Сервер ҷавоб намедиҳад. Як дақиқа сабр карда, «Дубора кӯшиш кун»-ро пахш кунед.', offline: true, timeout: true }
        : { error: 'Пайваст бо сервер нест. Интернетро тафтиш кунед.', offline: true });
    }
    clearTimeout(timer);
    newVersion(res.headers.get('x-build'));
    if (get && attempt < 2 && [502, 503, 504].includes(res.status)) { await sleep(2000 * (attempt + 1)); continue; }
    const data = await res.json().catch(() => ({}));
    if (data && typeof data.now === 'string') syncNow(data.now);
    if (!res.ok) throw new ApiError(res.status, data);
    return data;
  }
}

// ───── Рӯйдодҳо (SSE) ─────
const listeners = new Set();
let es = null;
export function connectEvents() {
  if (es) es.close();
  es = new EventSource('/api/events');
  es.onmessage = m => { let d; try { d = JSON.parse(m.data); } catch { return; } if (d.type === 'hello') newVersion(d.build); listeners.forEach(f => f(d)); };
}
export function disconnectEvents() { if (es) es.close(); es = null; }
export function useEvents(fn, deps = []) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => { const f = d => ref.current(d); listeners.add(f); return () => listeners.delete(f); }, deps);
}

// ───── Вақти Душанбе ─────
const TZ = 'Asia/Dushanbe';
const fmt = (o) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, ...o });
export const fTime = iso => iso ? fmt({ hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '';
export const fDate = iso => iso ? fmt({ day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso)) : '';
export const fDateTime = iso => iso ? `${fDate(iso)}, ${fTime(iso)}` : '';
const WD = ['якшанбе', 'душанбе', 'сешанбе', 'чоршанбе', 'панҷшанбе', 'ҷумъа', 'шанбе'];
export function fWeekday(iso) {
  const d = new Date(new Date(iso).getTime() + 5 * 3600000); return WD[d.getUTCDay()];
}
export function dushanbeToday() { return new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10); }
export function dushanbeDateOf(iso) { return new Date(new Date(iso).getTime() + 5 * 3600000).toISOString().slice(0, 10); }
export function since(iso) {
  if (!iso) return '';
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m >= 24 * 60) return `${Math.floor(m / 1440)} рӯз`;
  return m < 60 ? `${m} дақ.` : `${Math.floor(m / 60)} соат ${m % 60} дақ.`;
}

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

// ───── Ёрирасонҳо ─────
export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
export const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
export function deviceId() {
  let d = store.get('device');
  if (!d) { const ua = navigator.userAgent; const kind = /Mobi|Android|iPhone/.test(ua) ? 'Телефон' : 'Компютер'; d = `${kind}-${uuid().slice(0, 4)}`; store.set('device', d); }
  return d;
}

let toastTimer;
export function toast(msg, opts = {}) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); el.onclick = () => { el.style.display = 'none'; }; }
  el.className = 'toast' + (opts.big ? ' big' : '');
  el.textContent = msg; el.style.display = 'block';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.style.display = 'none'; }, opts.big ? 10000 : Math.max(3600, String(msg).length * 75)); // матни дароз дертар меистад
}

// Фарқи сатрҳо (LCS) барои муқоисаи ду кӯшиш
export function lineDiff(a, b) {
  const A = a.split('\n'), B = b.split('\n');
  const n = A.length, m = B.length;
  if (n * m > 4_000_000) return [...A.map(t => ({ t, k: 'del' })), ...B.map(t => ({ t, k: 'add' }))];
  const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push({ t: A[i], k: 'same', a: i + 1, b: j + 1 }); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) { out.push({ t: A[i], k: 'del', a: i + 1 }); i++; }
    else { out.push({ t: B[j], k: 'add', b: j + 1 }); j++; }
  }
  while (i < n) { out.push({ t: A[i], k: 'del', a: i + 1 }); i++; }
  while (j < m) { out.push({ t: B[j], k: 'add', b: j + 1 }); j++; }
  return out;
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
// Боркунии маълумот бо ҳолатҳои боршавӣ/хато
export function useLoad(fn, deps = []) {
  const [state, set] = useState({ loading: true, data: null, error: null });
  const r = useRef({ seq: 0, busy: 0, again: false, alive: true, fn }).current; r.fn = fn;
  // Хабарҳои зинда паёпай меоянд (40 шогирд якбора мефиристад): дархостҳо якҷоя мешаванд ва ҷавоби кӯҳна навро иваз намекунад
  const reload = useCallback(async (silent) => {
    if (silent && r.busy) { r.again = true; return; }
    const my = ++r.seq; r.busy++;
    if (!silent) set(s => ({ ...s, loading: !s.data }));
    try { const data = await r.fn(); if (my === r.seq && r.alive) set({ loading: false, data, error: null }); }
    catch (error) { if (my === r.seq && r.alive) set(s => ({ loading: false, data: s.data, error })); }
    finally { r.busy--; if (!r.busy && r.again) { r.again = false; setTimeout(() => { if (r.alive) reload(true); }, 400); } }
  }, []);
  useEffect(() => { r.alive = true; return () => { r.alive = false; }; }, []);
  useEffect(() => { reload(); }, deps);
  return [state, reload];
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
export const TOPIC = { io: 'Вуруд/баромад ва ҳисоб', cond: 'Шартҳо', loops: 'Даврҳо', arrays: 'Массивҳо', strings: 'Сатрҳо', funcs: 'Функсияҳо' };
export const TOPIC_KEYS = Object.keys(TOPIC);

// Соати сервер: фарқи соати дастгоҳ бо сервер (то таймери имтиҳон дуруст бошад)
let skew = 0;
export function syncNow(iso) { const t = Date.parse(iso); if (!Number.isNaN(t)) skew = t - Date.now(); }
export const serverNow = () => Date.now() + skew;
export function useTick(ms = 1000) {
  const [, f] = useState(0);
  useEffect(() => { const t = setInterval(() => f(x => x + 1), ms); return () => clearInterval(t); }, [ms]);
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
