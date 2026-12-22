// Network first, cached copy when offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open('pra-v1').then(async c => {
    try {
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch {
      return (await c.match(e.request)) || Response.error();
    }
  }));
});
self.addEventListener('install', e => e.waitUntil(caches.open('pra-v1').then(c => c.addAll(['./', 'index.html', 'style.css', 'app.js', 'store.js', 'tracker.js']))));
