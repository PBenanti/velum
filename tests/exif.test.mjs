// Test della lettura dei dati di scatto: node --test tests/exif.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leggiExif, rigaScatto, tempoLeggibile } from '../js/exif.js';

// Costruisce un JPEG minimo con un segmento EXIF e un'intestazione con le dimensioni.
export function jpegConExif({ le = true, orientamento = 1, larghezza = 6000, altezza = 4000 } = {}) {
  const ascii = s => [...s].map(c => c.charCodeAt(0)).concat([0]);
  const u16 = n => (le ? [n & 255, n >> 8] : [n >> 8, n & 255]);
  const u32 = n => (le ? [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255] : [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255]);
  const marca = ascii('NIKON CORPORATION'), modello = ascii('NIKON Z 8'), data = ascii('2026:07:14 09:31:05'), lente = ascii('NIKKOR Z 24-70mm f/2.8 S');
  // Disposizione: intestazione TIFF (8), IFD0 (2 + 4*12 + 4 = 54), dati IFD0, IFD Exif (2 + 6*12 + 4 = 78), dati Exif
  const d0 = 8 + 54, oMarca = d0, oModello = oMarca + marca.length, oExif = oModello + modello.length;
  const dE = oExif + 78, oTempo = dE, oDiaf = oTempo + 8, oData = oDiaf + 8, oFocale = oData + data.length, oLente = oFocale + 8;
  const voce = (tag, tipo, n, val) => [...u16(tag), ...u16(tipo), ...u32(n), ...val];
  const corto = n => [...u16(n), 0, 0];
  const tiff = [
    ...(le ? [0x49, 0x49] : [0x4D, 0x4D]), ...u16(42), ...u32(8),
    ...u16(4),
    ...voce(0x010F, 2, marca.length, u32(oMarca)), ...voce(0x0110, 2, modello.length, u32(oModello)),
    ...voce(0x0112, 3, 1, corto(orientamento)), ...voce(0x8769, 4, 1, u32(oExif)),
    ...u32(0),
    ...marca, ...modello,
    ...u16(6),
    ...voce(0x829A, 5, 1, u32(oTempo)), ...voce(0x829D, 5, 1, u32(oDiaf)), ...voce(0x8827, 3, 1, corto(400)),
    ...voce(0x9003, 2, data.length, u32(oData)), ...voce(0x920A, 5, 1, u32(oFocale)), ...voce(0xA434, 2, lente.length, u32(oLente)),
    ...u32(0),
    ...u32(1), ...u32(250), ...u32(56), ...u32(10), ...data, ...u32(350), ...u32(10), ...lente,
  ];
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const sof = [8, altezza >> 8, altezza & 255, larghezza >> 8, larghezza & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  const be16 = n => [n >> 8, n & 255];
  return new Uint8Array([0xFF, 0xD8, 0xFF, 0xE1, ...be16(app1.length + 2), ...app1, 0xFF, 0xC0, ...be16(sof.length + 2), ...sof, 0xFF, 0xD9]).buffer;
}

for (const le of [true, false]) test(`dati di scatto letti (${le ? 'Intel' : 'Motorola'})`, () => {
  const e = leggiExif(jpegConExif({ le }));
  assert.equal(e.fotocamera, 'NIKON Z 8');             // la marca non si ripete
  assert.equal(e.obiettivo, 'NIKKOR Z 24-70mm f/2.8 S');
  assert.equal(e.data, '2026-07-14T09:31:05');
  assert.equal(e.tempoTesto, '1/250 s'); assert.equal(e.diaframma, 5.6); assert.equal(e.iso, 400); assert.equal(e.focale, 35);
  assert.equal(e.larghezza, 6000); assert.equal(e.altezza, 4000);
  assert.equal(rigaScatto(e), '35 mm · f/5,6 · 1/250 s · ISO 400');
});

test('orientamento verticale: le dimensioni si scambiano', () => {
  const e = leggiExif(jpegConExif({ orientamento: 6 }));
  assert.equal(e.larghezza, 4000); assert.equal(e.altezza, 6000);
});

test('file non JPEG, troncati o guasti non rompono nulla', () => {
  assert.equal(leggiExif(new Uint8Array([1, 2, 3, 4]).buffer), null);
  assert.equal(leggiExif(new ArrayBuffer(0)), null);
  const buono = new Uint8Array(jpegConExif());
  for (const taglio of [6, 20, 40, 90, 150]) assert.ok(leggiExif(buono.slice(0, taglio).buffer) !== undefined);
  const guasto = buono.slice(); for (let i = 12; i < 80; i += 3) guasto[i] = 0xFF;
  assert.ok(typeof leggiExif(guasto.buffer) === 'object');
  assert.equal(rigaScatto(null), ''); assert.equal(rigaScatto({}), '');
});

test('tempi di posa leggibili', () => {
  assert.equal(tempoLeggibile(1 / 8000), '1/8000 s'); assert.equal(tempoLeggibile(0.5), '0,5 s'); assert.equal(tempoLeggibile(30), '30 s'); assert.equal(tempoLeggibile(0), '');
});
