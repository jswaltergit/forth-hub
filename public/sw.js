// FORTH Hub service worker.
// Keeps a copy of the app on the phone for when there's no connection. Nothing under /api is ever cached.
// It also shows push notifications from the Hub.

const CACHE = 'hub-v7';
const SHELL = [
  '/', '/app.css', '/app.js', '/manifest.webmanifest',
  '/icons/icon-180.png', '/icons/icon-192.png',
  '/fonts/Safiro-Regular.woff', '/fonts/Safiro-Medium.woff', '/fonts/Safiro-SemiBold.woff',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/go/')) return;

  // Always try the network first, so an update shows up on the very next
  // launch; the copy on the phone is only for when there's no connection.
  const key = req.mode === 'navigate' ? '/' : req;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); }
        return res;
      })
      .catch(() => caches.match(key)),
  );
});

// ---------- Push notifications ----------
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: e.data && e.data.text() }; }
  const title = d.title || 'FORTH Hub';
  const shown = self.registration.showNotification(title, {
    body: d.body || '',
    tag: d.tag,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url: d.url || '/' },
  });
  const badge = typeof d.badge === 'number' && self.navigator.setAppBadge
    ? (d.badge ? self.navigator.setAppBadge(d.badge) : self.navigator.clearAppBadge()).catch(() => {})
    : Promise.resolve();
  // Tell an open Hub to refresh its activity list.
  const tell = self.clients.matchAll({ type: 'window' }).then((cs) => cs.forEach((c) => c.postMessage({ type: 'event' })));
  e.waitUntil(Promise.all([shown, badge, tell]));
});

// Tapping a notification opens what it's about (or the Hub).
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const same = wins.find((w) => w.url === url);
    if (same) return same.focus();
    return self.clients.openWindow(url);
  })());
});
