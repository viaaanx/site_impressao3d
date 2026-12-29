const C = 'willabprint-8', F = ['/', '/styles.css', '/config.js', '/app.js', '/calc.js', '/store.js', '/art.js', '/ler3mf.js', '/arquivos.js', '/estudio.js', '/malha.js', '/visor.js', '/posts.js', '/reel.js', '/mp4.js', '/fonts/fredoka.woff2', '/fonts/rubik.woff2', '/icons/192.png', '/manifest.webmanifest'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const k = r.clone(); caches.open(C).then((c) => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === 'navigate' ? caches.match('/') : Response.error()))));
});
