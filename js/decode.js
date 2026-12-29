// Decodifica delle immagini: JPEG, PNG, WebP, AVIF, GIF, BMP (browser), TIFF (UTIF),
// DNG (anteprima sviluppata dalla fotocamera, incorporata nel file) e HEIC (libheif).
import { LATO_ANTEPRIMA } from './viewer.js';
import { analizzaDng, scegliAnteprima, eRidotta } from './dng.js';
import { leggiExif } from './exif.js';

export const ESTENSIONI = ['jpg', 'jpeg', 'jpe', 'png', 'webp', 'avif', 'gif', 'bmp', 'tif', 'tiff', 'dng', 'heic', 'heif'];
const RE_EST = new RegExp('\\.(' + ESTENSIONI.join('|') + ')$', 'i');
export const eImmagine = nome => RE_EST.test(nome);
const eTiff = nome => /\.tiff?$/i.test(nome);
export const eDng = nome => /\.dng$/i.test(nome);
export const eHeic = nome => /\.hei[cf]$/i.test(nome);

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

// Applica l'orientamento (valori EXIF da 1 a 8) a un'immagine già decodificata.
async function orienta(bmp, o) {
  if (!(o > 1 && o <= 8)) return bmp;
  const w = bmp.width, h = bmp.height, gira = o >= 5;
  const tela = new OffscreenCanvas(gira ? h : w, gira ? w : h), c = tela.getContext('2d');
  const T = { 2: [-1, 0, 0, 1, w, 0], 3: [-1, 0, 0, -1, w, h], 4: [1, 0, 0, -1, 0, h], 5: [0, 1, 1, 0, 0, 0], 6: [0, 1, -1, 0, h, 0], 7: [0, -1, -1, 0, h, w], 8: [0, -1, 1, 0, 0, w] }[o];
  c.setTransform(...T); c.drawImage(bmp, 0, 0); bmp.close();
  return createImageBitmap(tela);
}

// DNG: si mostra l'anteprima che la fotocamera ha già sviluppato e messo nel file. «altezza» chiede una miniatura.
export async function apriDng(file, altezza = 0) {
  const a = await analizzaDng((da, quanti) => file.slice(da, da + quanti).arrayBuffer(), file.size);
  const scelta = scegliAnteprima(a.anteprime, altezza), grande = scegliAnteprima(a.anteprime);
  if (!scelta) { const e = new Error('Questo DNG non contiene un\'anteprima già sviluppata.'); e.senzaAnteprima = true; throw e; }
  const pezzo = file.slice(scelta.da, scelta.da + scelta.lunghezza, 'image/jpeg');
  let bmp, orientata = false;
  if (scelta.tipo === 'jpeg') {
    // Se l'anteprima porta un proprio orientamento lo applica già il browser; altrimenti vale quello del DNG.
    try { const e = leggiExif(await pezzo.slice(0, 65536).arrayBuffer()); orientata = !!(e && e.orientamento > 1); } catch { /* si usa quello del DNG */ }
    const gira = !orientata && a.orientamento >= 5;
    const riduci = altezza && Math.min(scelta.w, scelta.h) > altezza * 1.5 ? { [gira ? 'resizeWidth' : 'resizeHeight']: altezza, resizeQuality: 'medium' } : undefined;
    bmp = await createImageBitmap(pezzo, riduci);
  } else {
    const rgb = new Uint8Array(await pezzo.arrayBuffer()), dati = new ImageData(scelta.w, scelta.h);
    for (let i = 0, k = 0; i < scelta.w * scelta.h; i++) { dati.data[k++] = rgb[i * 3]; dati.data[k++] = rgb[i * 3 + 1]; dati.data[k++] = rgb[i * 3 + 2]; dati.data[k++] = 255; }
    bmp = await createImageBitmap(dati);
  }
  if (!orientata) bmp = await orienta(bmp, a.orientamento);
  const gira = a.orientamento >= 5, dim = m => (m ? (gira ? { w: m.h, h: m.w } : { w: m.w, h: m.h }) : null);
  const origine = { tipo: 'dng', anteprima: dim(grande), sensore: dim(a.sensore), ridotta: eRidotta(grande, a.sensore), mono: a.mono, miniatura: grande.tipo === 'rgb' };
  const exif = { ...a.exif }; delete exif.orientamento;
  if (origine.sensore) { exif.larghezza = origine.sensore.w; exif.altezza = origine.sensore.h; }
  return { bitmap: bmp, origine, exif, xmp: a.xmp };
}

let heicPronto = null;
function caricaHeic() {
  if (!heicPronto) heicPronto = caricaScript('vendor/libheif-bundle.js').then(async () => { const l = self.libheif; return typeof l === 'function' ? l() : l; });
  return heicPronto;
}
export async function apriHeic(file) {
  const lib = await caricaHeic();
  const dec = new lib.HeifDecoder(), immagini = dec.decode(new Uint8Array(await file.arrayBuffer()));
  if (!immagini || !immagini.length) throw new Error('HEIC senza immagini');
  const img = immagini[0], w = img.get_width(), h = img.get_height();
  const dati = new ImageData(w, h);
  await new Promise((ok, ko) => img.display(dati, d => (d ? ok() : ko(new Error('HEIC non decodificabile')))));
  for (const i of immagini) { try { i.free(); } catch { /* già liberata */ } }
  return createImageBitmap(dati);
}

// Restituisce { intera, anteprima, w, h, origine?, exif?, xmp? }. L'orientamento è già applicato.
export async function decodifica(file) {
  let intera, extra = {};
  if (eDng(file.name)) { const r = await apriDng(file); intera = r.bitmap; extra = { origine: r.origine, exif: r.exif, xmp: r.xmp }; }
  else if (eHeic(file.name)) {
    // Safari apre gli HEIC da solo; altrove serve libheif.
    try { intera = await createImageBitmap(file); } catch { intera = await apriHeic(file); }
    extra = { origine: { tipo: 'heic' } };
  } else intera = eTiff(file.name) ? await decodificaTiff(file) : await createImageBitmap(file);
  const w = intera.width, h = intera.height;
  const lato = Math.max(w, h);
  if (lato <= LATO_ANTEPRIMA) return { intera, anteprima: intera, w, h, ...extra };
  const f = LATO_ANTEPRIMA / lato;
  const anteprima = await createImageBitmap(intera, {
    resizeWidth: Math.max(1, Math.round(w * f)),
    resizeHeight: Math.max(1, Math.round(h * f)),
    resizeQuality: 'high',
  });
  return { intera, anteprima, w, h, ...extra };
}
