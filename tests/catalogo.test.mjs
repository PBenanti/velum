// Test dei filtri e della riconciliazione del catalogo: node --test tests/catalogo.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filtra, riconcilia, filtriPredefiniti, filtriAttivi } from '../js/catalogo.js';

const voci = ['a.jpg', 'b.jpg', 'viaggio/c.jpg', 'viaggio/d.jpg', 'e.jpg'].map(p => ({ percorso: p, nome: p.split('/').pop() }));
const foto = {
  'a.jpg': { voto: 5, bandiera: 1, colore: 'rosso', parole: ['paesaggio', 'alba'], ricetta: true },
  'b.jpg': { voto: 2, bandiera: -1, parole: ['ritratto'] },
  'viaggio/c.jpg': { voto: 4, colore: 'verde', parole: ['paesaggio'] },
};
const cache = {
  'a.jpg': { rapporto: 1.5, exif: { data: '2026-07-14T09:00:00' } }, 'b.jpg': { rapporto: 0.667, exif: { data: '2026-07-12T10:00:00' } },
  'viaggio/c.jpg': { rapporto: 1, exif: { data: '2026-07-13T08:00:00' } }, 'viaggio/d.jpg': { rapporto: 1.5 },
};
const F = extra => ({ ...filtriPredefiniti(), ...extra });
const nomi = l => l.map(v => v.percorso);

test('senza filtri passano tutte, nell\'ordine dato', () => {
  assert.deepEqual(nomi(filtra(voci, foto, cache, F({}))), nomi(voci));
  assert.equal(filtriAttivi(F({})), false); assert.equal(filtriAttivi(F({ voto: 3 })), true);
});
test('voto, bandiera, etichetta, parola, nome, modificate', () => {
  assert.deepEqual(nomi(filtra(voci, foto, cache, F({ voto: 4 }))), ['a.jpg', 'viaggio/c.jpg']);
  assert.deepEqual(nomi(filtra(voci, foto, cache, F({ bandiera: 'scelte' }))), ['a.jpg']);
  assert.deepEqual(nomi(filtra(voci, foto, cache, F({ bandiera: 'non-scartate' }))), ['a.jpg', 'viaggio/c.jpg', 'viaggio/d.jpg', 'e.jpg']);
  assert.deepEqual(nomi(filtra(voci, foto, cache, F({ bandiera: 'scartate' }))), ['b.jpg']);
  assert.deepEqual(nomi(filtra(voci, foto, cache, F({ colore: 'verde' }))), ['viaggio/c.jpg']);
  assert.deepEqual(nomi(filtra(voci, foto, cache, F({ parola: 'paesaggio' }))), ['a.jpg', 'viaggio/c.jpg']);
  assert.deepEqual(nomi(filtra(voci, foto, cache, F({ testo: 'VIAGGIO' }))), ['viaggio/c.jpg', 'viaggio/d.jpg']);
  assert.deepEqual(nomi(filtra(voci, foto, cache, F({ modificate: true }))), ['a.jpg']);
  assert.deepEqual(nomi(filtra(voci, foto, cache, F({ parola: 'paesaggio', voto: 5 }))), ['a.jpg']);
});
test('formato: le foto di cui non si conoscono le misure restano fuori', () => {
  assert.deepEqual(nomi(filtra(voci, foto, cache, F({ orientamento: 'orizzontale' }))), ['a.jpg', 'viaggio/d.jpg']);
  assert.deepEqual(nomi(filtra(voci, foto, cache, F({ orientamento: 'verticale' }))), ['b.jpg']);
  assert.deepEqual(nomi(filtra(voci, foto, cache, F({ orientamento: 'quadrato' }))), ['viaggio/c.jpg']);
});
test('ordine per voto e per data; senza data in fondo', () => {
  assert.deepEqual(nomi(filtra(voci, foto, cache, F({}), 'voto')).slice(0, 3), ['a.jpg', 'viaggio/c.jpg', 'b.jpg']);
  assert.deepEqual(nomi(filtra(voci, foto, cache, F({}), 'data')), ['b.jpg', 'viaggio/c.jpg', 'a.jpg', 'viaggio/d.jpg', 'e.jpg']);
});
test('riconciliazione: una foto rinominata conserva voto e parole', () => {
  const f = { 'vecchia.jpg': { voto: 5, parole: ['alba'], impronta: '1000-42' }, 'sparita.jpg': { voto: 3, impronta: '7-7' }, 'ferma.jpg': { voto: 1, impronta: '5-5' } };
  const spostate = riconcilia(f, ['ferma.jpg', 'nuova/rinominata.jpg', 'altra.jpg'], { 'nuova/rinominata.jpg': '1000-42', 'altra.jpg': '9-9', 'ferma.jpg': '5-5' });
  assert.deepEqual(spostate, [['vecchia.jpg', 'nuova/rinominata.jpg']]);
  assert.equal(f['nuova/rinominata.jpg'].voto, 5); assert.equal(f['vecchia.jpg'], undefined);
  assert.equal(f['sparita.jpg'].voto, 3);      // resta, nel caso la foto ritorni
  assert.equal(f['altra.jpg'], undefined);
});
