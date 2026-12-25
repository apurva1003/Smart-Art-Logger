// Keeps the app working offline. Change VERSION whenever you publish new files.
const VERSION = 'v4';
const FILES = ['./', './index.html', './manifest.webmanifest', './css/style.css',
  './js/app.js', './js/db.js', './js/forms.js', './js/logic.js', './js/theme.js', './js/ui.js', './js/views.js',
  './fonts/figtree-latin-wght-normal.woff2', './fonts/figtree-latin-ext-wght-normal.woff2',
  './fonts/fredoka-latin-wght-normal.woff2', './fonts/fredoka-latin-ext-wght-normal.woff2',
  './icons/icon.svg', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png'];
const PREFIX = 'sm-art-', CACHE = PREFIX + VERSION;
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => (e.request.mode === 'navigate' ? await c.match('./index.html') : await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
});
