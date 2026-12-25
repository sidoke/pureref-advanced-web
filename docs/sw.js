// Network first, cached copy when offline.
const CACHE = 'pra-v8';
const PRECACHE = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'store.js',
  'firebase-config.js',
  'tracker.js',
  'assets/bg-cinema.jpg',
  'assets/bg-playlist.jpg',
  'assets/bg-diner.jpg',
  'assets/bg-candy.jpg'
];

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    try {
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch {
      return (await c.match(e.request)) || Response.error();
    }
  }));
});

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
