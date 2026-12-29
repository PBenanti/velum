import test from 'node:test';
import assert from 'node:assert/strict';
import { analizzaDng, scegliAnteprima, eRidotta } from '../js/dng.js';

// Costruisce un piccolo DNG: indice principale con miniatura RGB, due sotto-indici (grezzo e anteprima JPEG), indice EXIF.
function costruisci({ le = true, anteprima = [1200, 800], sensore = [6000, 4000], taglio = null, orientamento = 1, conJpeg = true, xmp = '' } = {}) {
  const pezzi = []; let lung = 8;
  const metti = b => { const da = lung; pezzi.push(b); lung += b.length; if (lung % 2) { pezzi.push(Buffer.alloc(1)); lung++; } return da; };
  const n16 = v => { const b = Buffer.alloc(2); le ? b.writeUInt16LE(v) : b.writeUInt16BE(v); return b; };
  const n32 = v => { const b = Buffer.alloc(4); le ? b.writeUInt32LE(v) : b.writeUInt32BE(v); return b; };
  const voce = (tag, tipo, quanti, valore) => Buffer.concat([n16(tag), n16(tipo), n32(quanti), valore.length === 4 ? valore : Buffer.concat([valore, Buffer.alloc(4 - valore.length)])]);
  const corto = (tag, v) => voce(tag, 3, 1, n16(v)), lungo = (tag, v) => voce(tag, 4, 1, n32(v));
  const testo = (tag, s) => { const b = Buffer.from(s + '\0', 'latin1'); return voce(tag, 2, b.length, b.length <= 4 ? b : n32(metti(b))); };
  const razionale = (tag, a, b) => voce(tag, 5, 1, n32(metti(Buffer.concat([n32(a), n32(b)]))));
  const ifd = (voci, seguente = 0) => metti(Buffer.concat([n16(voci.length), ...voci, n32(seguente)]));
  // un JPEG finto: basta l'inizio con le misure
  const jpeg = Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xC0, 0x00, 0x11, 0x08]), (() => { const b = Buffer.alloc(4); b.writeUInt16BE(anteprima[1], 0); b.writeUInt16BE(anteprima[0], 2); return b; })(), Buffer.alloc(120, 7)]);
  const daJpeg = metti(jpeg), daRgb = metti(Buffer.alloc(16 * 12 * 3, 99)), daGrezzo = metti(Buffer.alloc(64));
  const grezzo = [lungo(254, 0), lungo(256, sensore[0]), lungo(257, sensore[1]), corto(258, 14), corto(259, 7), corto(262, 32803), lungo(273, daGrezzo), corto(277, 1), lungo(279, 64)];
  if (taglio) grezzo.push(voce(50720, 4, 2, n32(metti(Buffer.concat([n32(taglio[0]), n32(taglio[1])])))));
  const sub = [ifd(grezzo)];
  if (conJpeg) sub.push(ifd([lungo(254, 1), lungo(256, 0), lungo(257, 0), corto(258, 8), corto(259, 7), corto(262, 6), lungo(273, daJpeg), corto(277, 3), lungo(279, jpeg.length)]));
  const exif = ifd([razionale(0x829A, 1, 500), razionale(0x829D, 28, 10), corto(0x8827, 200), testo(0x9003, '2026:07:14 09:31:05'), razionale(0x920A, 28, 1), testo(0xA434, 'Summilux 28 f/1.7 ASPH.')]);
  const zero = [lungo(254, 1), lungo(256, 16), lungo(257, 12), voce(258, 3, 3, n32(metti(Buffer.concat([n16(8), n16(8), n16(8)])))), corto(259, 1), corto(262, 2), testo(271, 'LEICA CAMERA AG'), testo(272, 'LEICA Q3'), lungo(273, daRgb), corto(274, orientamento), corto(277, 3), lungo(279, 16 * 12 * 3),
    voce(330, 4, sub.length, sub.length === 1 ? n32(sub[0]) : n32(metti(Buffer.concat(sub.map(n32))))), lungo(34665, exif), voce(50706, 1, 4, Buffer.from([1, 6, 0, 0]))];
  if (xmp) { const b = Buffer.from(xmp, 'utf8'); zero.push(voce(700, 1, b.length, n32(metti(b)))); }
  const primo = ifd(zero);
  const file = Buffer.concat([Buffer.from(le ? 'II' : 'MM', 'latin1'), n16(42), n32(primo), ...pezzi]);
  const leggi = async (da, quanti) => file.buffer.slice(file.byteOffset + da, file.byteOffset + da + quanti);
  return { leggi, dimensione: file.length };
}

test('trova anteprima JPEG, sensore, dati di scatto', async () => {
  const f = costruisci({});
  const a = await analizzaDng(f.leggi, f.dimensione);
  assert.equal(a.dng, true);
  assert.deepEqual(a.sensore, { w: 6000, h: 4000 });
  assert.equal(a.anteprime.length, 2);
  assert.deepEqual([a.anteprime[0].tipo, a.anteprime[0].w, a.anteprime[0].h], ['jpeg', 1200, 800]);   // misure lette dal flusso JPEG
  assert.equal(a.anteprime[1].tipo, 'rgb');
  assert.equal(a.exif.fotocamera, 'LEICA Q3');
  assert.equal(a.exif.tempoTesto, '1/500 s');
  assert.equal(a.exif.diaframma, 2.8);
  assert.equal(a.exif.iso, 200);
  assert.equal(a.exif.focale, 28);
  assert.equal(a.exif.data, '2026-07-14T09:31:05');
  assert.equal(a.exif.obiettivo, 'Summilux 28 f/1.7 ASPH.');
  assert.ok(a.letture <= 3, 'poche letture: ' + a.letture);
});

test('ordine dei byte inverso, area utile del sensore, orientamento, XMP', async () => {
  const f = costruisci({ le: false, taglio: [5952, 3968], orientamento: 6, xmp: '<x:xmpmeta><rdf:RDF xmp:Rating="4"/></x:xmpmeta>' });
  const a = await analizzaDng(f.leggi, f.dimensione);
  assert.deepEqual(a.sensore, { w: 5952, h: 3968 });
  assert.equal(a.orientamento, 6);
  assert.match(a.xmp, /Rating="4"/);
});

test('anteprima ridotta o a piena risoluzione; scelta per la miniatura', async () => {
  let f = costruisci({ anteprima: [1200, 800] }), a = await analizzaDng(f.leggi, f.dimensione);
  assert.equal(eRidotta(scegliAnteprima(a.anteprime), a.sensore), true);
  f = costruisci({ anteprima: [6000, 4000] }); a = await analizzaDng(f.leggi, f.dimensione);
  assert.equal(eRidotta(scegliAnteprima(a.anteprime), a.sensore), false);
  assert.equal(scegliAnteprima(a.anteprime, 240).w, 6000);          // l'unico JPEG: la miniatura RGB è troppo piccola e non è un JPEG
});

test('senza JPEG resta la miniatura RGB; un file qualunque è rifiutato', async () => {
  const f = costruisci({ conJpeg: false }), a = await analizzaDng(f.leggi, f.dimensione);
  assert.equal(scegliAnteprima(a.anteprime).tipo, 'rgb');
  const finto = Buffer.from('questo non è un DNG, è solo testo');
  await assert.rejects(analizzaDng(async (da, q) => finto.buffer.slice(finto.byteOffset + da, finto.byteOffset + da + q), finto.length));
});
