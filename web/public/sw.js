// Кэши оддии қолаби барнома: саҳифа бе интернет ҳам кушода мешавад (API кэш намешавад).
// Аввал шабака, баъд кэш. Файлҳои версиядор (app.js?v=…) — нусхаи кӯҳна аз кэш тоза мешавад.
const CACHE = 'codelab-v4';
// Телефон худро бо './sw.js?classic' сабт мекунад ва танҳо файлҳои худро мегирад (web/classic). Компютер: дизайни нав ва CSS-и саҳифаи масъала
const FILES = location.search === '?classic' ? ['classic.js', 'classic.css'] : ['app.js', 'styles.css', 'classic.css'];
// Ҳангоми насб маҳз ҳамон файлҳои версиядор гирифта мешаванд, ки саҳифа аллакай бор кардааст (аз кэши браузер, бе боркунии дубора)
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(['./', './fonts.css']);
    const page = await (await c.match('./')).text();
    const v = page.match(/\.\/app\.js(\?v=[\w-]+)?"/)?.[1] || '';
    await c.addAll(FILES.map(f => `./${f}${v}`));
  })());
  self.skipWaiting();
});
// Кэшҳои версияҳои пештара. Дар лаҳзаи ивазшавӣ service worker-и кӯҳна метавонад кэши худро аз нав созад — барои ҳамин ҳангоми ҳар кушодани саҳифа боз тоза мешавад
const clean = () => caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))));
self.addEventListener('activate', e => { e.waitUntil(clean()); self.clients.claim(); });
async function remember(req, res) {
  const cc = await caches.open(CACHE);
  const u = new URL(req.url);
  if (u.search) for (const k of await cc.keys()) { const ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search) await cc.delete(k); }
  await cc.put(req, res);
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate') e.waitUntil(clean());
  e.respondWith(fetch(e.request)
    .then(r => { if (r.ok) remember(e.request, r.clone()).catch(() => {}); return r; })
    .catch(async () => { const c = await caches.open(CACHE); return await c.match(e.request) || await c.match(e.request, { ignoreSearch: true }) || c.match('./'); }));
});
