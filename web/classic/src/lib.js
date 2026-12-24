import { h, render } from 'preact';
import { getLang } from './i18n.js';
import { useState, useEffect, useRef, useCallback } from 'preact/hooks';
import htm from 'htm';
export const html = htm.bind(h);
export { h, render, useState, useEffect, useRef, useCallback };
export * from './parts.js';   // қисмҳои намоён: ҳолат, тиреза, код, таймер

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

// ───── Ёрирасонҳо ─────
export function toggleTheme() {
  const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next; try { localStorage.setItem('theme3', next); } catch {}
}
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
