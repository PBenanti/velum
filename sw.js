// Service worker di Velum: l'app funziona senza rete.
// Ogni versione ha la propria copia locale completa. Una versione nuova si scarica in
// sottofondo e aspetta: entra in uso solo quando l'utente preme «Aggiorna ora» (o chiude
// tutte le finestre dell'app), così il codice in esecuzione corrisponde sempre alla
// versione mostrata nella barra.
const VERSIONE = '0.28.0';
const CACHE = 'velum-' + VERSIONE;
const GUSCIO = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest',
  'js/main.js', 'js/viewer.js', 'js/decode.js', 'js/files.js', 'js/guide.js', 'js/overlays.js',
  'js/geometria.js', 'js/ritaglio.js', 'js/versione.js', 'js/aggiornamenti.js', 'js/resa.js', 'js/varianti.js', 'js/esporta.js', 'js/aula.js', 'js/proiezione.js', 'proiezione.html', 'js/dng.js', 'js/xmp.js', 'js/aspetto.js', 'js/importate.js', 'js/tasti.js', 'js/icone.js', 'js/pdf.js', 'js/lezione-pdf.js', 'guida.html', 'libro.html', 'css/libro.css', 'js/libro.js', 'css/guida.css', 'js/guida.js', 'guida/indice.json', 'guida/immagini.json', 'guida/01.html', 'guida/02.html', 'guida/03.html', 'guida/04.html', 'guida/05.html', 'guida/06.html', 'guida/07.html', 'guida/08.html', 'guida/09.html', 'guida/10.html', 'guida/11.html', 'guida/12.html', 'guida/13.html', 'guida/14.html', 'guida/15.html', 'guida/16.html', 'guida/17.html', 'guida/18.html', 'guida/19.html', 'guida/20.html', 'fonts/newsreader-latin-opsz-normal.woff2', 'fonts/newsreader-latin-opsz-italic.woff2', 'fonts/newsreader-latin-ext-opsz-normal.woff2', 'fonts/newsreader-latin-ext-opsz-italic.woff2', 'manuale.html', 'manuale/setup-trovati.jpg', 'manuale/setup.jpg', 'manuale/convergenti.jpg', 'manuale/cartelle.jpg', 'manuale/analisi.jpg', 'manuale/bloccata.jpg', 'manuale/catalogo.jpg', 'manuale/costruzione.jpg', 'manuale/esporta.jpg', 'manuale/lezione.jpg', 'manuale/menu.jpg', 'manuale/proiezione.jpg', 'manuale/ritaglio.jpg', 'manuale/studio.jpg', 'manuale/tasti.jpg', 'manuale/tema-chiaro.jpg', 'manuale/varianti.jpg', 'vendor/libheif-bundle.js', 'js/exif.js', 'js/miniature.js', 'js/catalogo.js', 'js/griglia.js',
  'vendor/UTIF.js', 'vendor/pako_inflate.min.js',
  'icons/velum.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon-32.png',
];

self.addEventListener('install', e => {
  // cache: 'reload' scavalca la cache HTTP: si prende sempre ciò che è pubblicato ora.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(GUSCIO.map(u => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(nomi => Promise.all(nomi.filter(n => n.startsWith('velum-') && n !== CACHE).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', e => {
  if (e.data && e.data.tipo === 'salta') self.skipWaiting();
  if (e.data && e.data.tipo === 'versione' && e.ports[0]) e.ports[0].postMessage(VERSIONE);
});

self.addEventListener('fetch', e => {
  const richiesta = e.request, url = new URL(richiesta.url);
  if (richiesta.method !== 'GET' || url.origin !== location.origin) return;
  // Il numero dell'ultima versione pubblicata si chiede sempre alla rete.
  if (url.pathname.endsWith('/version.json')) { e.respondWith(fetch(richiesta, { cache: 'no-store' })); return; }
  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const inCache = await cache.match(richiesta, { ignoreSearch: true });
      if (inCache) return inCache;
      const r = await fetch(richiesta, { cache: 'no-cache' });
      if (r.ok) cache.put(richiesta, r.clone());
      return r;
    })
  );
});
