// Service worker: keeps the app itself available offline.
// Google and weather requests always go to the network (never cached here).
const CACHE = 'hub-v0.3.1';
const SHELL = ['./', 'index.html', 'styles.css', 'print-core.js', 'app.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png',
  'fonts/DelaGothicOne-400.woff2', 'fonts/InstrumentSans-400-700.woff2', 'tex/grain.png', 'tex/mottle.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  if (u.pathname.endsWith('/version.json')) return; // the update check always asks the server itself
  // Network first so updates show up; fall back to the saved copy when offline.
  // 'no-cache' makes the browser check with the server every time instead of trusting its own copy for 10 minutes.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => {
    const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html'))));
});
