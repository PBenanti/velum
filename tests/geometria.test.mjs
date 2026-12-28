// Test della geometria di ritaglio e rotazione: node --test tests/geometria.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applica } from '../js/viewer.js';
import * as G from '../js/geometria.js';

const W = 6000, H = 4000;
const vicino = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b)), `${a} ≠ ${b}`);

test('senza modifiche la vista coincide con l\'immagine', () => {
  const v = G.vistaNormale(G.geoPredefinita(), W, H);
  vicino(v.w, W, 1e-9); vicino(v.h, H, 1e-9);
  const [x, y] = applica(v.H, 1234, 567); vicino(x, 1234); vicino(y, 567);
  assert.ok(G.eIdentita(G.geoPredefinita()));
});

test('rotazione di 90° in senso orario: dimensioni scambiate e angoli al posto giusto', () => {
  const g = G.ruota90(G.geoPredefinita(), 1), v = G.vistaNormale(g, W, H);
  vicino(v.w, H); vicino(v.h, W);
  // l'angolo in alto a sinistra dell'immagine finisce in alto a destra
  const [x, y] = applica(v.H, 0, 0); vicino(x, H); vicino(y, 0);
  let q = g; for (let i = 0; i < 3; i++) q = G.ruota90(q, 1);
  assert.equal(q.k, 0);
});

test('lo specchio orizzontale scambia sinistra e destra; due specchi annullano', () => {
  const g = G.specchia(G.geoPredefinita(), 'o'), v = G.vistaNormale(g, W, H);
  const [x, y] = applica(v.H, 0, 0); vicino(x, W); vicino(y, 0);
  const gg = G.specchia(g, 'o'); assert.ok(G.eIdentita(gg));
  const gv = G.specchia(G.geoPredefinita(), 'v'), vv = G.vistaNormale(gv, W, H);
  const [x2, y2] = applica(vv.H, 0, 0); vicino(x2, 0); vicino(y2, H);
});

test('lo specchio dell\'immagine ruotata resta uno specchio di ciò che si vede', () => {
  for (const k of [0, 1, 2, 3]) for (const asse of ['o', 'v']) {
    let g = G.geoPredefinita(); for (let i = 0; i < k; i++) g = G.ruota90(g, 1);
    g = G.conAngolo(g, 7, W, H);
    const prima = G.vistaModifica(g, W, H), dopo = G.vistaModifica(G.specchia(g, asse), W, H);
    vicino(prima.w, dopo.w); vicino(prima.h, dopo.h);
    for (const [px, py] of [[100, 200], [5000, 3500], [3000, 10]]) {
      const [a, b] = applica(prima.H, px, py), [c, d] = applica(dopo.H, px, py);
      if (asse === 'o') { vicino(c, prima.w - a, 1e-6); vicino(d, b, 1e-6); } else { vicino(c, a, 1e-6); vicino(d, prima.h - b, 1e-6); }
    }
  }
});

test('con la rotazione fine il ritaglio automatico resta dentro l\'immagine e ne conserva la proporzione', () => {
  for (const ang of [-45, -12.3, -1, 0.5, 3, 20, 45]) {
    const g = G.conAngolo(G.geoPredefinita(), ang, W, H), c = G.ritaglioEffettivo(g, W, H);
    assert.ok(G.contenuto(c, ang, W, H));
    vicino(c.w / c.h, W / H, 1e-6);
    // è massimo: un po' più grande esce
    assert.ok(!G.contenuto({ ...c, w: c.w * 1.002, h: c.h * 1.002 }, ang, W, H));
  }
  const c5 = G.ritaglioEffettivo(G.conAngolo(G.geoPredefinita(), 5, W, H), W, H);
  assert.ok(c5.w < W && c5.w > 0.8 * W);
});

test('un ritaglio scelto si restringe attorno al suo centro quando l\'angolo cresce', () => {
  let g = { ...G.geoPredefinita(), formato: 'libero', ritaglio: { cx: 1500, cy: 800, w: 2500, h: 2000 } };
  assert.ok(G.contenuto(g.ritaglio, 0, W, H));
  g = G.conAngolo(g, 15, W, H);
  assert.ok(G.contenuto(g.ritaglio, 15, W, H));
  vicino(g.ritaglio.cx, 1500); vicino(g.ritaglio.cy, 800);
  vicino(g.ritaglio.w / g.ritaglio.h, 1.25, 1e-6);
  assert.ok(g.ritaglio.w < 2500);
});

test('verso() si ferma al bordo e non lo supera', () => {
  const da = { cx: 0, cy: 0, w: 1000, h: 1000 }, a = { cx: 4000, cy: 0, w: 1000, h: 1000 };
  const r = G.verso(da, a, 0, W, H);
  vicino(r.cx, W / 2 - 500, 1e-4);
  assert.ok(G.contenuto(r, 0, W, H));
});

test('i formati impongono la proporzione, in orizzontale e in verticale', () => {
  const base = { ...G.geoPredefinita(), ritaglio: { cx: 0, cy: 0, w: 3000, h: 3000 } };
  for (const [nome, f] of Object.entries(G.FORMATI_RITAGLIO)) {
    if (!f) continue;
    const o = G.conFormato(base, nome, W, H, false), v = G.conFormato(base, nome, W, H, true);
    vicino(o.ritaglio.w / o.ritaglio.h, f, 1e-6); vicino(v.ritaglio.w / v.ritaglio.h, 1 / f, 1e-6);
    assert.ok(G.contenuto(o.ritaglio, 0, W, H) && G.contenuto(v.ritaglio, 0, W, H));
  }
  // senza ritaglio scelto, il formato dà il più grande rettangolo centrato
  const q = G.ritaglioEffettivo(G.conFormato(G.geoPredefinita(), '1:1', W, H), W, H);
  vicino(q.w, H, 1e-6); vicino(q.h, H, 1e-6);
});

test('ruotare di 90° porta con sé il ritaglio', () => {
  const g = { ...G.geoPredefinita(), formato: 'libero', ritaglio: { cx: 1000, cy: -500, w: 2000, h: 1000 } };
  const prima = G.vistaNormale(g, W, H), r = G.ruota90(g, 1), dopo = G.vistaNormale(r, W, H);
  vicino(dopo.w, prima.h); vicino(dopo.h, prima.w);
  // il punto al centro del ritaglio resta al centro
  const inv = [W / 2 + 1000, H / 2 - 500];
  const [a, b] = applica(prima.H, ...inv), [c, d] = applica(dopo.H, ...inv);
  vicino(a, prima.w / 2); vicino(b, prima.h / 2); vicino(c, dopo.w / 2); vicino(d, dopo.h / 2);
  const indietro = G.ruota90(r, -1);
  vicino(indietro.ritaglio.cx, 1000); vicino(indietro.ritaglio.cy, -500);
});

test('la ricetta su file si rilegge identica', () => {
  let g = { ...G.geoPredefinita(), formato: '4:3', verticale: false, ritaglio: { cx: 300, cy: -200, w: 2400, h: 1800 } };
  g = G.conAngolo(G.ruota90(G.specchia(g, 'o'), 1), -6.5, W, H);
  const file = JSON.parse(JSON.stringify(G.serializza(g, W, H))), r = G.deserializza(file, W, H);
  assert.equal(r.k, g.k); assert.equal(r.specchio, g.specchio); assert.equal(r.formato, '4:3');
  vicino(r.angolo, g.angolo);
  for (const c of ['cx', 'cy', 'w', 'h']) vicino(r.ritaglio[c], g.ritaglio[c], 1e-5);
  // valori normalizzati: la stessa ricetta vale per un'anteprima più piccola
  const piccola = G.deserializza(file, W / 4, H / 4);
  vicino(piccola.ritaglio.w, g.ritaglio.w / 4, 1e-5);
});

test('una ricetta guasta non rompe nulla', () => {
  for (const o of [null, 42, 'x', {}, { angolo: 'abc', orientamento: 1e9, ritaglio: { l: -1 } }, { ritaglio: { cx: 9, cy: 9, l: 5, a: 5 } }]) {
    const g = G.deserializza(o, W, H), c = G.ritaglioEffettivo(g, W, H);
    assert.ok(Number.isFinite(c.w) && c.w > 0 && G.contenuto(c, g.angolo, ...G.dimOrientata(W, H, g.k)));
  }
});
