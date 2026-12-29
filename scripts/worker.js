const prefix = 'rally-room-v1-';
const cacheName = prefix + '$VERSION';
const paths = '$FILES';
const scope = self.registration.scope;
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    // Preload the shell and the complete game catalog before enabling offline play.
    for (let i = 0; i < paths.length; i += 12) {
      await cache.addAll(paths.slice(i, i+12).map(path => new Request(new URL(path, scope), {cache:'reload'})));
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if(req.method !== 'GET' || !req.url.startsWith(scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const key = req.mode === 'navigate' ? new URL('index.html',scope).href : req;
    return (await cache.match(key, {ignoreSearch: true})) || fetch(req);
  })());
});
