import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/geometria.js';
import { applica, inversa } from '../js/viewer.js';
import { genera, guidaPredefinita } from '../js/overlays.js';

const W = 6000, H = 4000;
const vicino = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b)), `${a} ≠ ${b}`);
const con = extra => ({ ...G.geoPredefinita(), ...extra });

test('senza prospettiva nulla cambia: la posa è l\'angolo', () => {
  assert.equal(G.posa(con({ angolo: 7 }), W, H), 7);
  assert.deepEqual(G.vistaNormale(con({ angolo: 7 }), W, H).H.slice(6), [0, 0, 1]);
  assert.equal(G.eIdentita(con({})), true);
  assert.equal(G.eIdentita(con({ pv: 10 })), false);
});

test('il ritaglio più grande sta sempre dentro l\'immagine deformata', () => {
  for (const [pv, po, angolo, k] of [[100, 0, 0, 0], [-100, 0, 0, 0], [0, 100, 0, 0], [60, -40, 12, 0], [-80, 80, -30, 1], [100, 100, 45, 3]]) {
    const geo = con({ pv, po, angolo, k }), v = G.vistaNormale(geo, W, H), inv = inversa(v.H);
    assert.ok(v.w > 100 && v.h > 100, 'il ritaglio non è degenere');
    for (const [x, y] of [[0, 0], [v.w, 0], [0, v.h], [v.w, v.h], [v.w / 2, v.h / 2]]) {
      const [ix, iy] = applica(inv, x, y);
      assert.ok(ix >= -1 && ix <= W + 1 && iy >= -1 && iy <= H + 1, `pv ${pv} po ${po} angolo ${angolo} k ${k}: (${ix.toFixed(1)}, ${iy.toFixed(1)}) fuori`);
    }
  }
});

test('prospettiva verticale: il lato alto si allarga, le linee convergenti tornano parallele', () => {
  const v = G.vistaModifica(con({ pv: 100 }), W, H);
  const alto = applica(v.H, W, 0)[0] - applica(v.H, 0, 0)[0], basso = applica(v.H, W, H)[0] - applica(v.H, 0, H)[0];
  assert.ok(alto > basso * 1.5, `${alto} contro ${basso}`);
  // il documento di modifica contiene l'immagine deformata, senza margini inutili
  const xs = [[0, 0], [W, 0], [0, H], [W, H]].map(p => applica(v.H, ...p));
  vicino(Math.min(...xs.map(p => p[0])), 0, 1e-6); vicino(Math.max(...xs.map(p => p[0])), v.w); vicino(Math.min(...xs.map(p => p[1])), 0, 1e-6); vicino(Math.max(...xs.map(p => p[1])), v.h);
});

test('ruotare di 90° e specchiare trasportano la prospettiva con l\'immagine', () => {
  const geo = con({ pv: 70, po: -30, angolo: 9 }), prima = G.vistaModifica(geo, W, H);
  const punti = [[0, 0], [W, 0], [1234, 3210], [W, H], [W / 3, H / 5]];
  // Coordinate nello spazio «r» (origine al centro dell'immagine): il documento di modifica può non essere centrato.
  const inR = (g, x, y) => { const v = G.vistaModifica(g, W, H), o = applica(v.H, W / 2, H / 2), q = applica(v.H, x, y); return [q[0] - o[0], q[1] - o[1]]; };
  for (const [x, y] of punti) {
    const [px, py] = inR(geo, x, y);
    let q = inR(G.ruota90(geo, 1), x, y); vicino(q[0], -py, 1e-6); vicino(q[1], px, 1e-6);
    q = inR(G.ruota90(geo, -1), x, y); vicino(q[0], py, 1e-6); vicino(q[1], -px, 1e-6);
    q = inR(G.specchia(geo, 'o'), x, y); vicino(q[0], -px, 1e-6); vicino(q[1], py, 1e-6);
    q = inR(G.specchia(geo, 'v'), x, y); vicino(q[0], px, 1e-6); vicino(q[1], -py, 1e-6);
  }
  assert.deepEqual([G.ruota90(G.ruota90(G.ruota90(G.ruota90(geo, 1), 1), 1), 1).pv, G.ruota90(G.ruota90(G.ruota90(G.ruota90(geo, 1), 1), 1), 1).po], [70, -30]);
});

test('la prospettiva viaggia nella ricetta; un ritaglio esistente viene ristretto', () => {
  const geo = G.conProspettiva(con({ ritaglio: { cx: 0, cy: 0, w: W, h: H } }), 80, 20, W, H);
  assert.ok(geo.ritaglio.w < W && G.contenuto(geo.ritaglio, G.posa(geo, W, H), W, H));
  const s = G.serializza(geo, W, H);
  assert.deepEqual(s.prospettiva, { verticale: 80, orizzontale: 20 });
  const d = G.deserializza(s, W, H);
  assert.deepEqual([d.pv, d.po], [80, 20]); vicino(d.ritaglio.w, geo.ritaglio.w, 1e-5);
  assert.equal(G.serializza(con({}), W, H).prospettiva, null);
  assert.deepEqual([G.deserializza({ orientamento: 0 }, W, H).pv, G.deserializza({ prospettiva: { verticale: 999 } }, W, H).pv], [0, 100]);
});

test('guida importata: adattata, a proporzione vera, ribaltata', () => {
  const r = { x: 10, y: 20, w: 900, h: 600 }, g = { ...guidaPredefinita('immagine'), immagine: 'abc', rapporto: 1 };
  assert.equal(genera(guidaPredefinita('immagine'), r).prim.length, 0);
  assert.deepEqual(genera(g, r).prim, [{ t: 'i', id: 'abc', x: 10, y: 20, w: 900, h: 600, so: false, sv: false }]);
  assert.deepEqual(genera({ ...g, vera: true }, r).prim[0], { t: 'i', id: 'abc', x: 160, y: 20, w: 600, h: 600, so: false, sv: false });
  const rib = genera({ ...g, vera: true, ribaltaO: true }, r).prim[0];
  assert.deepEqual([rib.x, rib.so, rib.sv], [160, true, false]);
});
