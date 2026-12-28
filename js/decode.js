// Decodifica delle immagini. Tappa 0: JPEG, PNG, WebP, AVIF (browser) e TIFF (UTIF).
import { LATO_ANTEPRIMA } from './viewer.js';

export const ESTENSIONI = ['jpg', 'jpeg', 'jpe', 'png', 'webp', 'avif', 'gif', 'bmp', 'tif', 'tiff'];
const RE_EST = new RegExp('\\.(' + ESTENSIONI.join('|') + ')$', 'i');
export const eImmagine = nome => RE_EST.test(nome);
const eTiff = nome => /\.tiff?$/i.test(nome);

let utifPronto = null;
function caricaScript(src) {
  return new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => ko(new Error('Impossibile caricare ' + src));
    document.head.appendChild(s);
  });
}
function caricaUtif() {
  if (!utifPronto) utifPronto = caricaScript('vendor/pako_inflate.min.js').then(() => caricaScript('vendor/UTIF.js'));
  return utifPronto;
}

async function decodificaTiff(file) {
  await caricaUtif();
  const buf = await file.arrayBuffer();
  const ifd = self.UTIF.decode(buf);
  if (!ifd.length) throw new Error('TIFF senza immagini');
  // Si prende la pagina più grande: alcuni TIFF hanno una miniatura come prima pagina.
  let pagina = ifd[0], area = 0;
  for (const p of ifd) {
    const w = p.t256 ? p.t256[0] : 0, h = p.t257 ? p.t257[0] : 0;
    if (w * h > area) { area = w * h; pagina = p; }
  }
  self.UTIF.decodeImage(buf, pagina, ifd);
  const rgba = self.UTIF.toRGBA8(pagina);
  const dati = new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength), pagina.width, pagina.height);
  return createImageBitmap(dati);
}

// Restituisce { intera, anteprima, w, h }. L'orientamento EXIF è applicato dal browser.
export async function decodifica(file) {
  const intera = eTiff(file.name) ? await decodificaTiff(file) : await createImageBitmap(file);
  const w = intera.width, h = intera.height;
  const lato = Math.max(w, h);
  if (lato <= LATO_ANTEPRIMA) return { intera, anteprima: intera, w, h };
  const f = LATO_ANTEPRIMA / lato;
  const anteprima = await createImageBitmap(intera, {
    resizeWidth: Math.max(1, Math.round(w * f)),
    resizeHeight: Math.max(1, Math.round(h * f)),
    resizeQuality: 'high',
  });
  return { intera, anteprima, w, h };
}
