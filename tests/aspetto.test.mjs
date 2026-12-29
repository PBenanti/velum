import test from 'node:test';
import assert from 'node:assert/strict';
import { regolaNeutra, regolaValida, eNeutra, coefficienti, filtroRegola, applicaRegola, filtroVista, vistaValida, VISTE } from '../js/aspetto.js';
import * as G from '../js/geometria.js';
import { genera, guidaPredefinita, TIPI } from '../js/overlays.js';

test('regolazione neutra: nessun filtro, colore invariato', () => {
  assert.equal(eNeutra(regolaNeutra()), true);
  assert.equal(filtroRegola(regolaNeutra()), '');
  assert.deepEqual(applicaRegola([0.2, 0.5, 0.8], regolaNeutra()), [0.2, 0.5, 0.8]);
});
test('coefficienti e filtro CSS', () => {
  assert.deepEqual(coefficienti({ l: 100, c: 100, s: -100 }), { b: 2, c: 1.6, s: 0 });
  assert.deepEqual(coefficienti({ l: -100, c: -100, s: 100 }), { b: 0.5, c: 0.4, s: 2 });
  assert.equal(filtroRegola({ l: 0, c: 50, s: 0, bn: true }), 'contrast(1.3) saturate(0)');
  assert.deepEqual(regolaValida({ l: 999, c: 'x', s: -12.4, bn: 1 }), { l: 100, c: 0, s: -12, bn: true });
});
test('bianco e nero rende grigi; la luminosità non esce dai limiti', () => {
  const [r, g, b] = applicaRegola([0.9, 0.2, 0.1], { l: 0, c: 0, s: 0, bn: true });
  assert.ok(Math.abs(r - g) < 1e-9 && Math.abs(g - b) < 1e-9);
  assert.deepEqual(applicaRegola([0.8, 0.8, 0.8], { l: 100, c: 0, s: 0 }), [1, 1, 1]);
});
test('le regolazioni viaggiano nella ricetta e contano come modifica', () => {
  const geo = { ...G.geoPredefinita(), regola: { l: 20, c: -10, s: 0, bn: true } };
  assert.equal(G.eIdentita(geo), false);
  const s = G.serializza(geo, 3000, 2000);
  assert.deepEqual(s.regolazioni, { luminosita: 20, contrasto: -10, saturazione: 0, biancoNero: true });
  assert.deepEqual(G.deserializza(s, 3000, 2000).regola, { l: 20, c: -10, s: 0, bn: true });
  assert.equal(G.serializza(G.geoPredefinita(), 3000, 2000).regolazioni, null);
  assert.deepEqual(G.deserializza({ orientamento: 90 }, 3000, 2000).regola, regolaNeutra());      // ricette scritte prima di questa versione
  assert.deepEqual(G.ruota90(geo, 1).regola, geo.regola);
});
test('viste di analisi', () => {
  assert.equal(filtroVista('normale'), '');
  assert.equal(filtroVista('masse', 1000), 'blur(12px)');
  assert.match(filtroVista('notan', 500), /^grayscale\(1\) blur\(6px\) url\(#velum-toni3\)$/);
  assert.equal(vistaValida('inventata'), 'normale');
  for (const v of VISTE) assert.equal(typeof filtroVista(v.id, 800), 'string');
});
test('costruzione passo per passo: ogni guida si monta fino a coincidere con quella intera', () => {
  const r = { x: 10, y: 20, w: 900, h: 600 };
  for (const t of TIPI.filter(x => !x.interattiva && !x.importata)) {
    for (const extra of [{}, { vera: true }, { rombo: true, mediane: true }, { ribaltaO: true, ruota: true }]) {
      const g = { ...guidaPredefinita(t.id), ...extra }, intera = genera(g, r);
      assert.ok(intera.passi && intera.passi.totale >= 1, t.id);
      assert.equal(intera.passi.nomi.length, intera.passi.totale, t.id);
      let prima = -1;
      for (let k = 0; k <= intera.passi.totale; k++) {
        const e = genera({ ...g, passi: k }, r);
        assert.ok(e.prim.length > prima, `${t.id}: il passo ${k} aggiunge qualcosa`);
        prima = e.prim.length;
      }
      assert.equal(genera({ ...g, passi: 0 }, r).prim.length, 0, t.id);
      assert.deepEqual(genera({ ...g, passi: intera.passi.totale }, r).prim, intera.prim, t.id);
    }
  }
  const arm = genera(guidaPredefinita('armatura'), r);
  assert.equal(arm.passi.totale, 5);
  assert.equal(genera({ ...guidaPredefinita('armatura'), passi: 1 }, r).prim.length, 2);
  assert.equal(genera({ ...guidaPredefinita('spirale'), passi: 3 }, r).prim.length, 6);
  assert.equal(genera(guidaPredefinita('fuga'), r).passi, null);
});
