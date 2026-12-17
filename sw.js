const CACHE = 'the-decan-ledger-v14'; // bumped 2026-12-17: correctness batch (ephemeris, Yes/No rubric, courts, AI switch, quintessence)
const MAX_RUNTIME_ENTRIES = 140; // core app only (no generated SEO pages precached) plus card images as viewed
const ASSETS = [
  './', './styles.css', './veil.css', './app.js', './astronomy-engine.min.js', './astrology.js', './veil-data.js',
  './veil-core.js', './veil-features.js', './ledger-core.js', './ledger.js',
  './brand.js', './ledger.css', './manifest.json',
  './assets/favicon.svg', './data/reference.json', './data/card-images.json'
];
// Card binaries are absent from the staged copy and may or may not be in
// the repo at deploy time. cache.addAll rejects the whole install on one
// 404, which would kill offline use over a card back, so binaries are
// optional: cached if present, skipped quietly if not. Card art still
// caches at runtime as it is viewed.
const OPTIONAL = ['./assets/card-back.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(async cache => {
    await cache.addAll(ASSETS);
    await Promise.all(OPTIONAL.map(url => cache.add(url).catch(() => {})));
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function trimCache(cache){
  const keys = await cache.keys();
  const core = new Set(ASSETS.map(x => new URL(x, self.registration.scope).href));
  const runtime = keys.filter(r => !core.has(r.url));
  for(const req of runtime.slice(0, Math.max(0, runtime.length - MAX_RUNTIME_ENTRIES))) await cache.delete(req);
}
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if(event.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request).then(res => {
      if(res.ok && url.origin === self.location.origin){
        const clone = res.clone();
        caches.open(CACHE).then(async cache => { await cache.put(event.request, clone); await trimCache(cache); }).catch(() => {});
      }
      return res;
    }).catch(() => event.request.mode === 'navigate' ? caches.match('./') : new Response('', { status:504, statusText:'Offline' })))
  );
});
