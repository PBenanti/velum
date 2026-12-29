// Lettura dei file DNG (e in genere dei TIFF con più immagini) senza caricarli interi in memoria:
// si leggono solo gli indici, per trovare l'anteprima già sviluppata dalla fotocamera, le misure del sensore,
// l'orientamento, i dati di scatto e i metadati XMP. Modulo puro, verificato da tests/dng.test.mjs.
import { campiScatto } from './exif.js';

const LUNGHEZZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };
const BLOCCO = 262144;

// «leggi(da, quanti)» restituisce una promessa con un ArrayBuffer. Qui si tiene in memoria l'ultimo blocco letto.
class Lettore {
  constructor(leggi, dimensione) { this.leggi = leggi; this.dimensione = dimensione; this.da = 0; this.dati = null; this.letture = 0; }
  async vista(da, quanti) {
    if (da < 0 || quanti < 0 || da + quanti > this.dimensione) throw new Error('fuori dal file');
    if (!this.dati || da < this.da || da + quanti > this.da + this.dati.byteLength) {
      const lung = Math.min(Math.max(quanti, BLOCCO), this.dimensione - da);
      this.dati = await this.leggi(da, lung); this.da = da; this.letture++;
    }
    return new DataView(this.dati, da - this.da, quanti);
  }
}

async function leggiIfd(L, dove, le) {
  const n = (await L.vista(dove, 2)).getUint16(0, le);
  if (n > 512) throw new Error('indice non valido');
  const v = await L.vista(dove, 2 + n * 12 + 4), voci = new Map();
  const righe = [];
  for (let i = 0; i < n; i++) {
    const p = 2 + i * 12;
    righe.push({ tag: v.getUint16(p, le), tipo: v.getUint16(p + 2, le), quanti: v.getUint32(p + 4, le), qui: dove + p + 8, altrove: v.getUint32(p + 8, le) });
  }
  const seguente = v.getUint32(2 + n * 12, le);
  for (const r of righe) {
    const passo = LUNGHEZZE[r.tipo] || 0, lung = passo * r.quanti;
    if (!lung) continue;
    const testo = r.tipo === 2 || r.tag === 700;
    if (!testo && r.quanti > 64) continue;                 // tabelle lunghe: non servono
    if (testo && lung > 2097152) continue;
    let d;
    try { d = await L.vista(lung <= 4 ? r.qui : r.altrove, lung); } catch { continue; }
    if (testo) {
      const ottetti = new Uint8Array(d.buffer, d.byteOffset, lung);
      let fine = ottetti.indexOf(0); if (fine < 0 || r.tag === 700) fine = lung;
      voci.set(r.tag, r.tag === 700 ? new TextDecoder('utf-8').decode(ottetti) : String.fromCharCode(...ottetti.subarray(0, Math.min(fine, 512))).trim());
      continue;
    }
    const valori = [];
    for (let k = 0; k < r.quanti; k++) {
      const o = k * passo;
      if (r.tipo === 1 || r.tipo === 7) valori.push(d.getUint8(o));
      else if (r.tipo === 6) valori.push(d.getInt8(o));
      else if (r.tipo === 3) valori.push(d.getUint16(o, le));
      else if (r.tipo === 8) valori.push(d.getInt16(o, le));
      else if (r.tipo === 4 || r.tipo === 13) valori.push(d.getUint32(o, le));
      else if (r.tipo === 9) valori.push(d.getInt32(o, le));
      else if (r.tipo === 5) { const den = d.getUint32(o + 4, le); valori.push(den ? d.getUint32(o, le) / den : 0); }
      else if (r.tipo === 10) { const den = d.getInt32(o + 4, le); valori.push(den ? d.getInt32(o, le) / den : 0); }
      else if (r.tipo === 11) valori.push(d.getFloat32(o, le));
      else if (r.tipo === 12) valori.push(d.getFloat64(o, le));
    }
    voci.set(r.tag, valori);
  }
  return { voci, seguente };
}

const uno = (m, tag, se = 0) => { const v = m.get(tag); return Array.isArray(v) && v.length ? v[0] : se; };

// Restituisce { dng, sensore: {w,h}, orientamento, anteprime: [{w,h,da,lunghezza,tipo}], grezzo, mono, exif, xmp, letture }.
// Le misure non tengono ancora conto dell'orientamento: chi mostra l'immagine lo applica.
export async function analizzaDng(leggi, dimensione) {
  const L = new Lettore(leggi, dimensione);
  const t = await L.vista(0, 8), ordine = t.getUint16(0), le = ordine === 0x4949;
  if (!(le || ordine === 0x4D4D) || t.getUint16(2, le) !== 42) throw new Error('Non è un file TIFF o DNG.');
  const immagini = [], visti = new Set();
  let ifd0 = null, exif = new Map();
  async function visita(dove, livello) {
    while (dove > 0 && !visti.has(dove) && visti.size < 40) {
      visti.add(dove);
      let r; try { r = await leggiIfd(L, dove, le); } catch { return; }
      if (!ifd0) ifd0 = r.voci;
      immagini.push(r.voci);
      if (livello < 3) for (const s of r.voci.get(330) || []) await visita(s, livello + 1);
      dove = r.seguente;
    }
  }
  await visita(t.getUint32(4, le), 0);
  if (!ifd0) throw new Error('File senza immagini.');
  const dExif = uno(ifd0, 34665);
  if (dExif) { try { exif = (await leggiIfd(L, dExif, le)).voci; } catch { /* senza dati di scatto */ } }

  const anteprime = []; let grezzo = null;
  for (const m of immagini) {
    const w = uno(m, 256), h = uno(m, 257), compressione = uno(m, 259, 1), foto = uno(m, 262, -1), bit = uno(m, 258, 8), campioni = uno(m, 277, 1);
    const eGrezzo = foto === 32803 || foto === 34892 || bit > 8;
    if (eGrezzo) {
      if (w && h && (!grezzo || w * h > grezzo.w * grezzo.h)) {
        const taglio = m.get(50720);
        grezzo = { w: taglio && taglio.length === 2 && taglio[0] > 0 ? Math.round(taglio[0]) : w, h: taglio && taglio.length === 2 && taglio[1] > 0 ? Math.round(taglio[1]) : h, mono: campioni === 1 && foto !== 32803, compressione, bit };
      }
      continue;
    }
    const strisce = m.get(273) || [], lunghezze = m.get(279) || [];
    if ((compressione === 7 || compressione === 6) && strisce.length === 1 && lunghezze.length === 1 && lunghezze[0] > 64) anteprime.push({ w, h, da: strisce[0], lunghezza: lunghezze[0], tipo: 'jpeg' });
    else if (compressione === 6 && uno(m, 513) && uno(m, 514) > 64) anteprime.push({ w, h, da: uno(m, 513), lunghezza: uno(m, 514), tipo: 'jpeg' });
    else if (compressione === 1 && foto === 2 && campioni === 3 && bit === 8 && strisce.length === 1 && w && h && lunghezze[0] >= w * h * 3) anteprime.push({ w, h, da: strisce[0], lunghezza: w * h * 3, tipo: 'rgb' });
  }
  // Un'anteprima JPEG deve cominciare davvero come un JPEG, e le sue misure si leggono dal flusso se l'indice non le dà.
  const buone = [];
  for (const a of anteprime) {
    if (a.da + a.lunghezza > dimensione) continue;
    if (a.tipo === 'jpeg') {
      let v; try { v = await L.vista(a.da, Math.min(a.lunghezza, 65536)); } catch { continue; }
      if (v.getUint16(0) !== 0xFFD8) continue;
      const mis = misureJpeg(v); if (mis) { a.w = mis.w; a.h = mis.h; }
    }
    if (a.w > 0 && a.h > 0) buone.push(a);
  }
  buone.sort((a, b) => b.w * b.h - a.w * a.h);
  const scatto = campiScatto(ifd0, exif);
  return {
    dng: ifd0.has(50706), sensore: grezzo ? { w: grezzo.w, h: grezzo.h } : null, grezzo, mono: !!(grezzo && grezzo.mono),
    orientamento: uno(ifd0, 274, 1), anteprime: buone, exif: scatto, xmp: typeof ifd0.get(700) === 'string' ? ifd0.get(700) : null, letture: L.letture,
  };
}

function misureJpeg(v) {
  let p = 2;
  while (p + 9 <= v.byteLength) {
    if (v.getUint8(p) !== 0xFF) return null;
    const m = v.getUint8(p + 1);
    if (m === 0xD8 || (m >= 0xD0 && m <= 0xD7)) { p += 2; continue; }
    if ((m >= 0xC0 && m <= 0xCF) && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { h: v.getUint16(p + 5), w: v.getUint16(p + 7) };
    if (m === 0xDA) return null;
    p += 2 + v.getUint16(p + 2);
  }
  return null;
}

// Sceglie l'anteprima: la più grande per guardare la foto, la più piccola che basta per una miniatura.
export function scegliAnteprima(anteprime, altezzaMinima = 0) {
  if (!anteprime.length) return null;
  const jpeg = anteprime.filter(a => a.tipo === 'jpeg'), lista = jpeg.length ? jpeg : anteprime;
  if (!altezzaMinima) return lista[0];
  const bastano = lista.filter(a => Math.min(a.w, a.h) >= altezzaMinima);
  return bastano.length ? bastano[bastano.length - 1] : lista[0];
}

// L'anteprima è «ridotta» quando è sensibilmente più piccola dell'immagine del sensore.
export function eRidotta(anteprima, sensore) {
  if (!anteprima || !sensore) return false;
  return Math.max(anteprima.w, anteprima.h) < 0.9 * Math.max(sensore.w, sensore.h);
}
