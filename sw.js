// FA-r4 service worker: offline-first cache for the whole game.
// Versioned cache name - bump the "fort-vN" suffix whenever any app file
// below changes, and the activate step drops the old fort-* caches.

const CACHE = 'fort-v6';

// Explicit precache list: every app file that exists in the repo
// (index.html, the stylesheet, every js module, both icons, the manifest).
// tests/r4_pwa_test.js walks the tree and fails if this list drifts.
const APP_FILES = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './assets/icon-512.svg',
  './assets/icon-maskable-512.svg',
  './js/boot.js',
  './js/camera.js',
  './js/chopper.js',
  './js/collision.js',
  './js/config.js',
  './js/enemies.js',
  './js/fort.js',
  './js/audio.js',
  './js/game.js',
  './js/hud.js',
  './js/input.js',
  './js/level.js',
  './js/main.js',
  './js/radar.js',
  './js/render.js',
  './js/weapons.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('fort-') && k !== CACHE).map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

// cache-first, network fallback; anything fetched from the network is
// mirrored into the cache so the game keeps working offline.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;

  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(e.request)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(e.request, copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html'));
    }),
  );
});

// allow a waiting worker to be activated straight away
self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});
