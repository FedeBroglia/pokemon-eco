/* Pokémon Eco — Lightweight Network-First PWA Service Worker
 * Enables true full-screen Android Chrome "Install app" while always
 * fetching fresh updates immediately when online. */
const CACHE_NAME = 'pokemon-eco-pwa-v41';

self.addEventListener('install', function (event) {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; })
            .map(function (k) { return caches.delete(k); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  const isSameOriginCode = reqUrl.origin === self.location.origin &&
    (/\/$|(\.(html|css|js|webmanifest)$)/i.test(reqUrl.pathname));
  event.respondWith(
    fetch(event.request, isSameOriginCode ? { cache: 'no-cache' } : undefined).catch(function () {
      return caches.match(event.request);
    })
  );
});
