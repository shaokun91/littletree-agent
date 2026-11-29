const CACHE = 'littletree-mobile-4013a28d87d9';
const ROOT = new URL('./', self.location.href);
const ASSETS = ['index.html', 'app.js', 'domain.js', 'app.css', 'lucide.min.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS.map(path => new URL(path, ROOT).href)))));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('littletree-mobile-') && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('message', event => { if (event.data === 'ACTIVATE_UPDATE') self.skipWaiting(); });
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return;
  const asset = url.pathname.slice(ROOT.pathname.length);
  if (event.request.mode === 'navigate' && (asset === '' || asset === 'index.html')) {
    event.respondWith((async () => {
      try { const response = await fetch(event.request); if (response.ok) return response; } catch {}
      return (await caches.open(CACHE)).match(new URL('index.html', ROOT).href);
    })());
  } else if (ASSETS.includes(asset)) event.respondWith((async () => (await caches.open(CACHE)).match(new URL(asset, ROOT).href) || fetch(event.request))());
});
