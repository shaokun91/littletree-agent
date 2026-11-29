const CACHE = 'littletree-mobile-b07cfd68d512';
const ROOT = new URL('./', self.location.href);
const ASSETS = ['index.html', 'app.js', 'domain.js', 'planning.js', 'participation.js', 'app.css', 'modern.css', 'glass.css', 'lucide.min.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png', 'icons/apple-touch-icon.png'];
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
      const shell = await (await caches.open(CACHE)).match(new URL('index.html', ROOT).href);
      return shell || fetch(event.request);
    })());
  } else if (ASSETS.includes(asset)) event.respondWith((async () => (await caches.open(CACHE)).match(new URL(asset, ROOT).href) || fetch(event.request))());
});
