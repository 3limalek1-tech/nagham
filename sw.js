const VERSION = 'nagham-v5';
const SHELL = [
  './', './index.html', './css/styles.css',
  './js/app.js', './js/ui.js', './js/store.js', './js/player.js', './js/offline.js',
  './js/data.js', './js/radio.js', './js/music.js', './js/library.js', './js/search.js',
  './catalog.json', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => Promise.allSettled(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const isCode = (req) => req.destination === 'document' || req.destination === 'script' || req.destination === 'style' || /\.(js|css|html|json|webmanifest)$/.test(new URL(req.url).pathname);

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    if (req.mode === 'navigate') {
      e.respondWith(fetch(new Request(req, { cache: 'reload' })).catch(() => caches.match('./index.html')));
      return;
    }
    if (isCode(req)) {
      // network first so a fix always lands; cache is the offline fallback
      e.respondWith(
        fetch(new Request(req, { cache: 'reload' }))
          .then((res) => {
            if (res && res.ok) caches.open(VERSION).then((c) => c.put(req, res.clone()));
            return res;
          })
          .catch(() => caches.match(req))
      );
      return;
    }
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res && res.ok) caches.open(VERSION).then((c) => c.put(req, res.clone()));
        return res;
      }))
    );
    return;
  }

  if (req.destination === 'audio') {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
  }
});
