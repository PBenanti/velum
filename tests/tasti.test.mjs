import test from 'node:test';
import assert from 'node:assert/strict';
import { AZIONI, mappa, assegna, pulisci, tastoDi, normale, etichetta } from '../js/tasti.js';

test('i tasti predefiniti sono tutti diversi e assegnabili', () => {
  const tasti = AZIONI.map(a => a.tasto);
  assert.equal(new Set(tasti).size, tasti.length);
  for (const t of tasti) assert.equal(normale(t), t);
  assert.equal(mappa({}).size, AZIONI.length);
  assert.equal(mappa(null).get('f'), 'adatta');
});
test('tasti riservati e non assegnabili', () => {
  for (const k of ['1', '+', '?', ' ', 'ArrowLeft', 'F1', 'Enter', '']) assert.equal(normale(k), null, k);
  assert.equal(normale('Q'), 'q');
  assert.match(assegna({}, 'adatta', '5').errore, /riservato/);
});
test('assegnare: tasto libero, tasto occupato, ritorno al predefinito', () => {
  let r = assegna({}, 'ruota-sx', 'q'); assert.deepEqual(r.personali, { 'ruota-sx': 'q' });
  const m = mappa(r.personali);
  assert.equal(m.get('q'), 'ruota-sx'); assert.equal(m.has('['), false); assert.equal(tastoDi(r.personali, 'ruota-sx'), 'q');
  assert.match(assegna(r.personali, 'ruota-dx', 'Q').errore, /Ruota di 90° a sinistra/);
  assert.match(assegna({}, 'adatta', 'z').errore, /Zoom al 100%/);
  r = assegna(r.personali, 'ruota-sx', '['); assert.deepEqual(r.personali, {});
  // il tasto lasciato libero da un'azione spostata si può dare a un'altra
  r = assegna(assegna({}, 'adatta', 'q').personali, 'cento', 'f'); assert.deepEqual(r.personali, { adatta: 'q', cento: 'f' });
  assert.equal(mappa(r.personali).get('f'), 'cento'); assert.equal(mappa(r.personali).has('z'), false);
});
test('dati salvati non validi vengono scartati', () => {
  assert.deepEqual(pulisci({ adatta: '7', inesistente: 'k', cento: 'K', griglia: 'k', nero: '' }), { cento: 'k', nero: '' });
  assert.deepEqual(pulisci('rotto'), {});
  assert.equal(mappa({ nero: '' }).has('n'), false);
  assert.equal(etichetta('q'), 'Q'); assert.equal(etichetta(''), '—');
});
