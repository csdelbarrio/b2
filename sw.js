/* B2 service worker: precache everything, serve cache-first, work fully offline.
   Bump CACHE on every change so phones pick up the new files. */
var CACHE = 'b2-v1';
var ASSETS = [
  './',
  'index.html',
  'manifest.json',
  'css/style.css',
  'js/check.js',
  'js/speech.js',
  'js/app.js',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'data/uoe-part1.json',
  'data/uoe-part2.json',
  'data/uoe-part3.json',
  'data/uoe-part4.json',
  'data/reading-part5.json',
  'data/reading-part6.json',
  'data/reading-part7.json',
  'data/listening-part1.json',
  'data/listening-part2.json',
  'data/listening-part3.json',
  'data/listening-part4.json',
  'data/flashcards.json'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return c.addAll(ASSETS.map(function (u) { return new Request(u, { cache: 'reload' }); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('index.html').then(function (r) { return r || fetch(req); }));
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      return hit || fetch(req).then(function (res) {
        if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
        return res;
      });
    })
  );
});
