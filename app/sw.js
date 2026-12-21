/* Service worker: offline openen + pushmeldingen */
const VERSIE = 'kanaal-v6';
const SCHIL = ['./', 'index.html', 'app.css', 'app.js', 'data.js', 'kantoor.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSIE).then(c => c.addAll(SCHIL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSIE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// App-bestanden: eerst netwerk (altijd de nieuwste versie), anders cache. GitHub-API nooit cachen.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(res => {
      const kopie = res.clone();
      caches.open(VERSIE).then(c => c.put(e.request, kopie));
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { titel: e.data && e.data.text() }; }
  const titel = d.titel || 'Kanaal';
  e.waitUntil(Promise.all([
    self.registration.showNotification(titel, {
      body: d.tekst || '',
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      tag: d.tag || undefined,
      data: { url: d.url || '#/vandaag' },
    }),
    d.badge != null && self.navigator.setAppBadge ? self.navigator.setAppBadge(d.badge).catch(() => {}) : null,
  ]));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const doel = (e.notification.data && e.notification.data.url) || '#/vandaag';
  e.waitUntil((async () => {
    const vensters = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const v of vensters) {
      v.postMessage({ type: 'open', url: doel });
      return v.focus();
    }
    return self.clients.openWindow(new URL('./' + doel, self.registration.scope).href);
  })());
});
