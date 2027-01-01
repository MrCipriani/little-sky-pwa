const CACHE_NAME = 'little-sky-v7';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './assets/icon.svg',
  './js/config.js',
  './js/assets.js',
  './js/audio.js',
  './js/state.js',
  './js/effects.js',
  './js/actors.js',
  './js/renderer.js',
  './js/main.js'
];
const MEDIA_ASSETS = [
  './assets/bg/sunny.webp',
  './assets/bg/beach.webp',
  './assets/bg/playground.webp',
  './assets/bg/stormy.webp',
  './assets/bg/windy.webp',
  './assets/bg/snowy.webp',
  './assets/bg/rainbow.webp',
  './assets/bg/fireworks.webp',
  './assets/sfx/thunder.wav',
  './assets/sfx/bark.wav',
  './assets/sfx/meow.wav',
  './assets/sfx/bubble_pop.wav',
  './assets/sfx/firework_launch.wav',
  './assets/sfx/firework_boom.wav',
  './assets/sfx/giggle.wav',
  './assets/sfx/seagull.wav',
  './assets/sfx/ribbit.wav',
  './assets/sfx/owl.wav',
  './assets/sfx/quack.wav',
  './assets/sfx/munch.wav',
  './assets/sfx/purr.wav',
  './assets/sfx/penguin.wav',
  './assets/sfx/rain_loop.wav',
  './assets/sfx/wind_loop.wav',
  './assets/sfx/surf_loop.wav'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(SHELL_ASSETS);
      await Promise.allSettled(
        MEDIA_ASSETS.map((url) =>
          fetch(url).then((res) => {
            if (res && res.status === 200 && res.type === 'basic') {
              return cache.put(url, res);
            }
            return null;
          })
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
      const fetchPromise = fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            return caches.open(CACHE_NAME)
              .then((cache) => cache.put(event.request, copy))
              .catch(() => {})
              .then(() => response);
          }
          return response;
        })
        .catch(() => {
          if (cached) return cached;
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html', { ignoreSearch: true })
              .then((shell) => shell || caches.match('./', { ignoreSearch: true }))
              .then((shell) => shell || Response.error());
          }
          return Response.error();
        });

      if (cached) {
        event.waitUntil(fetchPromise);
        return cached;
      }
      return fetchPromise;
    })
  );
});
