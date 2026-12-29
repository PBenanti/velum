// Service worker di Velum: l'app funziona senza rete.
// Ogni versione ha la propria copia locale completa. Una versione nuova si scarica in
// sottofondo e aspetta: entra in uso solo quando l'utente preme «Aggiorna ora» (o chiude
// tutte le finestre dell'app), così il codice in esecuzione corrisponde sempre alla
// versione mostrata nella barra.
const VERSIONE = '0.22.0';
const CACHE = 'velum-' + VERSIONE;
const GUSCIO = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest',
  'js/main.js', 'js/viewer.js', 'js/decode.js', 'js/files.js', 'js/guide.js', 'js/overlays.js',
  'js/geometria.js', 'js/ritaglio.js', 'js/versione.js', 'js/aggiornamenti.js', 'js/resa.js', 'js/varianti.js', 'js/esporta.js', 'js/aula.js', 'js/proiezione.js', 'proiezione.html', 'js/dng.js', 'js/xmp.js', 'js/aspetto.js', 'js/importate.js', 'js/tasti.js', 'js/icone.js', 'js/pdf.js', 'js/lezione-pdf.js', 'guida.html', 'css/guida.css', 'js/guida.js', 'guida/indice.json', 'guida/immagini.json', 'guida/04.html', 'guida/tavole/adams-tetons.jpg', 'guida/tavole/atget-portale.jpg', 'guida/tavole/atget-saint-cloud.jpg', 'guida/tavole/atget-vetrina.jpg', 'guida/tavole/caillebotte-pioggia.jpg', 'guida/tavole/cameron-herschel.jpg', 'guida/tavole/degas-vaso.jpg', 'guida/tavole/emerson-ninfee.jpg', 'guida/tavole/evans-alabama.jpg', 'guida/tavole/hine-mechanic.jpg', 'guida/tavole/hiroshige-acquazzone.jpg', 'guida/tavole/hokusai-onda.jpg', 'guida/tavole/le-gray-brick.jpg', 'guida/tavole/le-gray-vague.jpg', 'guida/tavole/moholy-torre.jpg', 'guida/tavole/nadar-ritratto.jpg', 'guida/tavole/osullivan-chelle.jpg', 'guida/tavole/riis-bandits-roost.jpg', 'guida/tavole/stieglitz-steerage.jpg', 'guida/tavole/stieglitz-terminal.jpg', 'guida/tavole/stieglitz-winter.jpg', 'guida/tavole/vermeer-lattaia.jpg', 'guida/tavole/watkins-yosemite.jpg', 'guida/tavole/becher-castelletti.jpg', 'guida/tavole/klein-gun-1.jpg', 'guida/tavole/arbus-identical-twins.jpg', 'guida/tavole/avedon-dovima.jpg', 'guida/tavole/sander-giovani-contadini.jpg', 'guida/tavole/eggleston-greenwood.jpg', 'guida/tavole/eggleston-memphis.jpg', 'guida/tavole/frank-parade.jpg', 'guida/tavole/frank-trolley.jpg', 'guida/tavole/friedlander-new-york.jpg', 'guida/tavole/giacomelli-pretini.jpg', 'guida/tavole/giacomelli-scanno.jpg', 'guida/tavole/moriyama-stray-dog.jpg', 'guida/tavole/robert-adams-new-west.jpg', 'guida/tavole/salgado-serra-pelada.jpg', 'guida/tavole/winogrand-central-park-zoo.jpg', 'guida/tavole/winogrand-los-angeles.jpg', 'guida/tavole/adams-moonrise.jpg', 'guida/tavole/basilico-fabbriche.jpg', 'guida/tavole/cartier-bresson-hyeres.jpg', 'guida/tavole/cartier-bresson-saint-lazare.jpg', 'guida/tavole/ghirri-alpe-di-siusi.jpg', 'guida/tavole/kertesz-meudon.jpg', 'guida/tavole/sugimoto-caribbean.jpg', 'fonts/newsreader-latin-opsz-normal.woff2', 'fonts/newsreader-latin-opsz-italic.woff2', 'fonts/newsreader-latin-ext-opsz-normal.woff2', 'fonts/newsreader-latin-ext-opsz-italic.woff2', 'manuale.html', 'manuale/setup-trovati.jpg', 'manuale/setup.jpg', 'manuale/convergenti.jpg', 'manuale/cartelle.jpg', 'manuale/analisi.jpg', 'manuale/bloccata.jpg', 'manuale/catalogo.jpg', 'manuale/costruzione.jpg', 'manuale/esporta.jpg', 'manuale/lezione.jpg', 'manuale/menu.jpg', 'manuale/proiezione.jpg', 'manuale/ritaglio.jpg', 'manuale/studio.jpg', 'manuale/tasti.jpg', 'manuale/tema-chiaro.jpg', 'manuale/varianti.jpg', 'vendor/libheif-bundle.js', 'js/exif.js', 'js/miniature.js', 'js/catalogo.js', 'js/griglia.js',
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
