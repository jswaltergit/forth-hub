// FORTH Hub service worker.
// Keeps the app shell on the phone so it opens instantly, and fetches fresh
// copies in the background. Nothing under /api is ever cached.
// Push notifications are added here in a later step.

const CACHE = 'hub-v1';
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
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Pages: try the network first so updates show up, fall back to the copy on the phone.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); return res; })
        .catch(() => caches.match('/')),
    );
    return;
  }

  // Everything else: the copy on the phone straight away, refreshed in the background.
  e.respondWith(
    caches.match(req).then((cached) => {
      const fresh = fetch(req)
        .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })
        .catch(() => cached);
      return cached || fresh;
    }),
  );
});
