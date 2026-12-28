// Service worker di Velum: l'app funziona senza rete e si aggiorna da sola.
// Strategia: si risponde dalla copia locale e intanto si scarica la versione nuova,
// che vale dal caricamento successivo.
const CACHE = 'velum-0.3.0';
const GUSCIO = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest',
  'js/main.js', 'js/viewer.js', 'js/decode.js', 'js/files.js', 'js/guide.js', 'js/overlays.js', 'js/geometria.js', 'js/ritaglio.js',
  'vendor/UTIF.js', 'vendor/pako_inflate.min.js',
  'icons/velum.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon-32.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(GUSCIO)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(nomi => Promise.all(nomi.filter(n => n !== CACHE).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const richiesta = e.request;
  if (richiesta.method !== 'GET' || new URL(richiesta.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const inCache = await cache.match(richiesta, { ignoreSearch: true });
      const rete = fetch(richiesta).then(r => { if (r.ok) cache.put(richiesta, r.clone()); return r; }).catch(() => inCache);
      return inCache || rete;
    })
  );
});
