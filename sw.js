const C = 'willabprint-23', F = ['/', '/styles.css', '/config.js', '/app.js', '/calc.js', '/store.js', '/art.js', '/ler3mf.js', '/arquivos.js', '/agente.js', '/avisos.js', '/vitrine.js', '/tour.js', '/fonts/fredoka.woff2', '/fonts/rubik.woff2', '/icons/192.png', '/manifest.webmanifest'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || /\/baixar\/|novidades\.json/.test(e.request.url)) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const k = r.clone(); caches.open(C).then((c) => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === 'navigate' ? caches.match('/') : Response.error()))));
});
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(Promise.all([self.registration.showNotification(d.titulo || 'Willab Print', { body: d.texto || '', tag: d.id, icon: '/icons/192.png', badge: '/icons/selo.png', lang: 'pt-BR' }), self.clients.matchAll({ type: 'window' }).then((l) => l.forEach((c) => c.postMessage('aviso')))]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => (l[0] ? l[0].focus() : self.clients.openWindow('/#avisos'))));
});
