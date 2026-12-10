/* Офлайн-кэш. При каждом обновлении кода меняй номер в CACHE (mural-v20 -> mural-v10). */
const CACHE = 'mural-v12';
const FILES = [
  './', 'index.html', 'manifest.webmanifest',
  'css/style.css',
  'js/core.js', 'js/store.js', 'js/image.js', 'js/tiles.js', 'js/gestures.js', 'js/level.js',
  'js/camera.js', 'js/calib.js', 'js/transform.js', 'js/ui.js', 'js/projects.js', 'js/colorwin.js', 'js/palettes.js', 'js/colors.js', 'js/extras.js', 'js/keystone.js', 'xr.html', 'js/xr.js', 'js/xr-math.js', 'js/main.js',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request))
  );
});
