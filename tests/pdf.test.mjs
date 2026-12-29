import test from 'node:test';
import assert from 'node:assert/strict';
import { creaPdf } from '../js/pdf.js';

test('struttura del PDF: intestazione, pagine, tabella degli oggetti con le posizioni giuste', () => {
  const jpeg = n => Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) % 256);
  const pagine = [{ jpeg: jpeg(500), w: 1754, h: 1240, larghezza: 841.89, altezza: 595.28 }, { jpeg: jpeg(1300), w: 1754, h: 1240, larghezza: 841.89, altezza: 595.28 }];
  const pdf = creaPdf(pagine, { titolo: 'Lezione «à è ì» 1', data: new Date(Date.UTC(2026, 11, 29, 10, 5, 0)) });
  const testo = Buffer.from(pdf).toString('latin1');
  assert.ok(testo.startsWith('%PDF-1.4\n'));
  assert.ok(testo.trimEnd().endsWith('%%EOF'));
  assert.match(testo, /\/Type \/Pages \/Count 2 /);
  assert.equal((testo.match(/\/Type \/Page /g) || []).length, 2);
  assert.match(testo, /\/CreationDate \(D:20261229100500Z\)/);
  assert.match(testo, /\/Title <FEFF004C0065007A/);
  const inizio = +testo.match(/startxref\n(\d+)\n/)[1];
  assert.ok(testo.slice(inizio).startsWith('xref\n0 10\n'));
  const righe = testo.slice(inizio).split('\n').slice(2, 12);
  assert.equal(righe[0], '0000000000 65535 f ');
  for (let k = 1; k <= 9; k++) assert.ok(testo.slice(+righe[k].slice(0, 10)).startsWith(`${k} 0 obj\n`), `oggetto ${k}`);
  // i dati dell'immagine sono inseriti senza alterazioni
  const dove = testo.indexOf('/Length 1300 >>\nstream\n') + '/Length 1300 >>\nstream\n'.length;
  assert.deepEqual([...pdf.subarray(dove, dove + 1300)], [...jpeg(1300)]);
});
