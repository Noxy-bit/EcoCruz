const CACHE = 'ecocruz-offline-v1';
const OFFLINE = './offline.html';
const publicPages = new Set([
  '',
  'index.html',
  'privacidad.html',
  'terminos.html',
  'eliminar-cuenta.html',
].map((path) => new URL(path, self.registration.scope).pathname));

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(OFFLINE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith('ecocruz-offline-') && key !== CACHE)
      .map((key) => caches.delete(key))
  )));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || request.mode !== 'navigate' ||
      url.origin !== self.location.origin || !publicPages.has(url.pathname)) return;

  event.respondWith(fetch(request).catch(async () => {
    const fallback = await caches.match(OFFLINE, { cacheName: CACHE });
    return fallback || Response.error();
  }));
});
