const V = 'flux-v22';
const SHELL = ['./', 'index.html', 'manifest.json', 'css/app.css', 'css/icons.css', 'js/app.js', 'js/api.js', 'js/db.js', 'js/player.js', 'js/icons.js', 'js/wave.js', 'js/md5.js', 'js/navidrome.js', 'js/taste.js', 'js/importer.js', 'js/tags.js', 'js/output.js', 'js/artist.js', 'js/rank.js', 'icons/icon.svg', 'icons/app-180.png', 'icons/app-192.png', 'icons/app-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(x => x.startsWith('flux-') && x !== V && x !== 'flux-img').map(x => caches.delete(x))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || r.headers.has('range')) return;
  if (u.origin === location.origin) // сеть, при обрыве — кэш
    e.respondWith(fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); } return res; })
      .catch(() => caches.match(r, { ignoreSearch: true })));
  else if (r.destination === 'image') // обложки: сначала кэш, с обработкой opaque-ответов
    e.respondWith(caches.open('flux-img').then(async c => {
      const cached = await c.match(r);
      if (cached) return cached;
      try {
        const res = await fetch(r, { mode: 'no-cors' });
        if (res.type === 'opaque') {
          const copy = new Response(res.body, {
            headers: { 'Content-Type': res.headers.get('Content-Type') || 'image/jpeg' }
          });
          c.put(r, copy).catch(() => {});
        } else {
          c.put(r, res.clone()).catch(() => {});
          const keys = await c.keys(); if (keys.length > 300) c.delete(keys[0]);
        }
        return res;
      } catch {
        return new Response('', { status: 404 });
      }
    }));
});