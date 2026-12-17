const CACHE = 'the-veil-v7';
const MAX_RUNTIME_ENTRIES = 140; // core files plus the 78 card images, with headroom
const ASSETS = [
  './', './styles.css', './app.js', './astrology.js', './manifest.json',
  './assets/favicon.svg', './assets/card-back.png', './data/reference.json', './data/card-images.json'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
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
    }).catch(() => caches.match('./')))
  );
});
