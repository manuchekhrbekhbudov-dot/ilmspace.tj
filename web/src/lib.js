import { h, render } from 'preact';
import { getLang } from './i18n.js';
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'preact/hooks';
import htm from 'htm';
import { Icon } from './icons.js';
export { Icon };
export const html = htm.bind(h);
export { h, render, useState, useEffect, useLayoutEffect, useRef, useCallback };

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
  AC: ['Ҷавоби дуруст', 'v-ok', 'check'],
  WA: ['Ҷавоби нодуруст', 'v-bad', 'x'],
  CE: ['Хатои компилятсия', 'v-warn', 'alert'],
  RE: ['Хатои вақти иҷро', 'v-bad', 'x'],
  TLE: ['Аз маҳдудияти вақт гузашт', 'v-bad', 'timer'],
  MLE: ['Аз маҳдудияти хотира гузашт', 'v-bad', 'x'],
  OLE: ['Баромади аз ҳад зиёд', 'v-bad', 'x'],
  SE: ['Хидмати санҷиш ҷавоб надод', 'v-se', 'alert'],
  queued: ['Дар навбат', 'v-info', 'clock'],
  running: ['Санҷида мешавад', 'v-info', 'clock'],
  OK: ['Иҷро шуд', 'v-ok', 'check'],
};
export function Verdict({ v, extra }) {
  const [t, c, i] = VERDICT[v] || [v, 'v-none', ''];
  return html`<span class=${'v ' + c}>${i ? html`<${Icon} n=${i} s=${16} />` : ''}<span>${t}${extra ? html` · ${extra}` : ''}</span></span>`;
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
const TOAST_ICON = { ok: 'check', warn: 'alert', bad: 'ban', info: 'bell' };
const CLASSIC_ICON = { comment: '💬 ', hand: '✋ ', pin: '📌 ' };   // саҳифаи масъала дар намуди пештара (classic.js)
/** Паёми кӯтоҳ. opts.tone: ok | warn | bad | info; opts.icon — нишонаи дигар; opts.big — паёми муҳим (дертар меистад) */
export function toast(msg, opts = {}) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); el.onclick = hideToast; }
  const tone = opts.tone || 'info';
  clearTimeout(toastTimer); el.style.display = 'none'; void el.offsetWidth;   // аниматсия аз нав сар мешавад
  const classic = document.documentElement.classList.contains('classic');
  el.className = `toast t-${tone}${opts.big ? ' big' : ''}`;
  render(classic ? html`<span key="t">${(CLASSIC_ICON[opts.icon] || (tone === 'ok' ? '✓ ' : '')) + msg}</span>` : html`<div class="ti-row" key=${Date.now()}><${Icon} n=${opts.icon || TOAST_ICON[tone]} s=${opts.big ? 24 : 20} /><span>${msg}</span></div>`, el);
  el.style.display = 'block';
  toastTimer = setTimeout(hideToast, opts.big ? 10000 : Math.max(3600, String(msg).length * 75)); // матни дароз дертар меистад
}
function hideToast() {
  const el = document.getElementById('toast'); if (!el) return;
  clearTimeout(toastTimer); el.classList.add('bye'); toastTimer = setTimeout(() => { el.style.display = 'none'; }, 180);
}

/** Матнро ба буфер нусха мекунад; агар браузер иҷозат надиҳад — роҳи кӯҳна, баъд паём */
export async function copyText(text, msg = 'Нусха шуд.') {
  let ok = true;
  try { await navigator.clipboard.writeText(text); }
  catch { const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { ok = document.execCommand('copy'); } catch { ok = false; } t.remove(); }
  toast(ok ? msg : 'Нусха нашуд — матнро интихоб карда, худатон нусха кунед.', { tone: ok ? 'ok' : 'warn' });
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
const SKELETON = [['1 / 5', 20], ['1 / 9', 56], ['1 / 8', 56], ['1 / 6', 20], ['1 / -1', 1], ['1 / 8', 64], ['9 / -1', 64], ['1 / 8', 64], ['9 / -1', 64], ['1 / 8', 64], ['9 / -1', 64]];
export function Loading({ text = 'Бор мешавад…', inline }) {
  // Агар дер шавад (сервер хоб буд ё нав мешавад), фаҳмонем ва тугмаи «аз нав бор кун» нишон диҳем
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 8000); return () => clearTimeout(t); }, []);
  return html`<div class=${'loading' + (inline ? ' inline' : '')} role="status"><div>${text}</div><div class="ld-line"></div>
    ${slow && html`<div class="slowload">Сервер дер ҷавоб медиҳад. Агар сайт муддате кушода набуд, сервер то 1 дақиқа «бедор» мешавад.
      <div><button class="btn sm" onClick=${() => location.reload()}>Саҳифаро аз нав бор кун</button></div></div>`}
    ${!inline && !slow && html`<div class="sk" aria-hidden="true">${SKELETON.map(([c, hgt]) => html`<i style=${`grid-column:${c};height:${hgt}px`}></i>`)}</div>`}</div>`;
}
export function Empty({ title, icon, children }) {
  return html`<div class="empty">${icon ? html`<${Icon} n=${icon} s=${32} />` : ''}<h3>${title}</h3><div>${children}</div></div>`;
}
export function ErrorBox({ error, retry }) {
  const off = error?.data?.offline;
  // Рӯз/масъалаи ҳанӯз пӯшида — ин хато нест: саҳифаи ороми «пӯшида» нишон медиҳем
  if (error?.status === 403 && /пӯшида|кушода нашудааст/.test(error.message || '')) return html`<div class="lockcard" data-testid="locked-day">
    <${Icon} n="lock" s=${32} /><h1>Ҳанӯз пӯшида аст</h1>
    <p>${error.message}</p>
    <a class="btn p lg" href="#/course"><${Icon} n="left" />Ба нақшаи курс</a></div>`;
  // Шогирди нав, ки ҳанӯз дар гурӯҳ нест — ин ҳам хато нест, балки қадами навбатӣ
  if (error?.status === 404 && /ҳанӯз дар гурӯҳ нестед/.test(error.message || '')) return html`<div class="lockcard" data-testid="no-group">
    <${Icon} n="groups" s=${32} /><h1>Аввал ба гурӯҳ ҳамроҳ шавед</h1>
    <p>Рамзи даъватро аз устод гиред ва дар саҳифаи асосӣ нависед. Агар аллакай навишта бошед — тасдиқи устодро интизор шавед.</p>
    <a class="btn p lg" href="#/">Ба саҳифаи асосӣ</a></div>`;
  return html`<div class=${'notice ' + (off ? 'warn' : 'bad')} role="alert">
    <b>${off ? 'Интернет нест' : 'Хато'}</b>: ${error?.message || String(error)}
    ${retry && html` <button class="btn sm" onClick=${retry}>Дубора кӯшиш кун</button>`}
  </div>`;
}
const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]';
/** Қабати болоӣ: равзана ва меню рост ба <body> меоянд — ҳаракат ва буриши саҳифа ба онҳо таъсир намекунад */
export function Portal({ children }) {
  const host = useRef(null);
  if (!host.current) { host.current = document.createElement('div'); host.current.className = 'layer'; }
  useLayoutEffect(() => { const el = host.current; document.body.appendChild(el); return () => { render(null, el); el.remove(); }; }, []);
  useLayoutEffect(() => { render(children, host.current); });
  return null;
}
/** Рафтори умумии равзана ва панел: фокус дар дохил мемонад, Escape мепӯшад (матни навишташуда гум намешавад),
    саҳифаи зер намелағжад, баъд фокус ба ҷои пештара бармегардад. Танҳо қабати болотарин ба тугмаҳо ҷавоб медиҳад. */
function useDialog(box, shut) {
  useEffect(() => {
    const was = document.activeElement, el = box.current;
    (el.querySelector('[data-focus]') || el).focus({ preventScroll: true });
    const key = e => {
      if ([...document.querySelectorAll('[data-dialog]')].pop() !== el) return;
      if (e.key === 'Escape') { if (e.target.tagName === 'TEXTAREA' && e.target.value) return; e.stopPropagation(); return shut.current(); }
      if (e.key !== 'Tab') return;
      const all = [...el.querySelectorAll(FOCUSABLE)].filter(x => x.offsetParent !== null); if (!all.length) return;
      const first = all[0], last = all[all.length - 1], now = document.activeElement;
      if (e.shiftKey && (now === first || now === el)) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && now === last) { e.preventDefault(); first.focus(); }
    };
    addEventListener('keydown', key);
    const o = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', key); document.documentElement.style.overflow = o; was?.focus?.({ preventScroll: true }); };
  }, []);
}
/** Равзана. Дар телефон — варақа аз поён. */
export const Modal = props => html`<${Portal}><${ModalBox} ...${props} /><//>`;
function ModalBox({ title, onClose, wide, fixed, cls = '', children }) {
  const box = useRef(null); const [closing, setClosing] = useState(false);
  const shut = useRef(); shut.current = () => { if (closing || fixed) return; setClosing(true); setTimeout(onClose, 170); };
  useDialog(box, shut);
  // Дар телефон варақаро ба поён кашида пӯшидан мумкин аст
  const drag = useRef(null);
  const onStart = e => { if (box.current.scrollTop <= 0 && innerWidth <= 640) drag.current = e.touches[0].clientY; };
  const onMove = e => { if (drag.current === null) return; const d = Math.max(0, e.touches[0].clientY - drag.current); if (box.current.scrollTop <= 0) box.current.style.transform = d > 6 ? `translateY(${d}px)` : ''; };
  const onEnd = e => { if (drag.current === null) return; const d = e.changedTouches[0].clientY - drag.current; drag.current = null; box.current.style.transform = ''; if (d > 110 && box.current.scrollTop <= 0) shut.current(); };
  return html`<div class=${'modal-bg' + (closing ? ' closing' : '')} onClick=${e => e.target === e.currentTarget && shut.current()}>
    <div class=${'modal' + (wide ? ' wide' : '') + (cls ? ' ' + cls : '')} role="dialog" aria-modal="true" aria-label=${title} data-dialog tabindex="-1" ref=${box} onTouchStart=${onStart} onTouchMove=${onMove} onTouchEnd=${onEnd}>
      <div class="modal-h"><h2>${title}</h2><div class="spacer"></div>${fixed ? '' : html`<button class="btn ghost icon-btn" onClick=${() => shut.current()} aria-label="Пӯшидан"><${Icon} n="x" /></button>`}</div>
      ${typeof children === 'function' ? children(() => shut.current()) : children}
    </div></div>`;
}
/** Панели паҳлуӣ (дар телефон — тамоми экран) */
export const Drawer = props => html`<${Portal}><${DrawerBox} ...${props} /><//>`;
function DrawerBox({ label, kicker, title, onClose, children }) {
  const box = useRef(null); const [closing, setClosing] = useState(false);
  const shut = useRef(); shut.current = () => { if (closing) return; setClosing(true); setTimeout(onClose, 170); };
  useDialog(box, shut);
  return html`<div class=${'drawer-bg' + (closing ? ' closing' : '')} onClick=${() => shut.current()}></div><div class=${'drawer' + (closing ? ' closing' : '')} role="dialog" aria-modal="true" aria-label=${label || title} data-dialog tabindex="-1" ref=${box}>
    <div class="dr-h"><div>${kicker ? html`<div class="kicker">${kicker}</div>` : ''}<h2>${title}</h2></div><button class="btn ghost icon-btn" onClick=${() => shut.current()} aria-label="Пӯшидан"><${Icon} n="x" /></button></div>
    ${children}</div>`;
}
/** Саволи тасдиқ ба ҷои confirm/prompt-и браузер. Бармегардонад: true/false ё матни навишташуда (null — бекор).
    opts: { title, text, ok, danger, input: { label, value, must } } — must: бояд айнан ҳамин матн навишта шавад */
export function ask({ title, text, ok = 'Ҳа', danger, input }) {
  return new Promise(resolve => {
    const host = document.createElement('div'); document.body.appendChild(host);
    const done = v => { render(null, host); host.remove(); resolve(v); };
    render(html`<${AskBox} ...${{ title, text, ok, danger, input }} done=${done} />`, host);
  });
}
function AskBox({ title, text, ok, danger, input, done }) {
  const [v, setV] = useState(input?.value || '');
  const allow = !input || (input.must ? v.trim() === input.must : !!v.trim());
  const yes = e => { e.preventDefault(); if (allow) done(input ? v.trim() : true); };
  return html`<${ModalBox} title=${title} cls="ask" onClose=${() => done(input ? null : false)}>${close => html`<form class="form" onSubmit=${yes}>
    ${text ? html`<p>${text}</p>` : ''}
    ${input ? html`<label class="f">${input.label}<input class="i" data-focus value=${v} onInput=${e => setV(e.target.value)} autocomplete="off" spellcheck=${false} /></label>` : ''}
    <div class="ask-b"><button type="button" class="btn" data-focus=${danger && !input ? '' : undefined} onClick=${close}>Бекор кун</button><button class=${'btn ' + (danger ? 'dang' : 'p')} data-focus=${danger || input ? undefined : ''} disabled=${!allow}>${ok}</button></div></form>`}<//>`;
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
    <div class="diff-h">${changed ? `${changed} сатр тағйир ёфт (− хориҷ, + илова)` : 'Код якхела аст'}</div>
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
