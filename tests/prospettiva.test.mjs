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

// ---------- Prospettiva da due linee ----------
{
  const W = 3000, H = 2000;
  const avanti = (geo, q) => { const m = G.matricePosa(G.posa(geo, W, H)); const d = m[6] * q[0] + m[7] * q[1] + m[8]; return [(m[0] * q[0] + m[1] * q[1] + m[2]) / d, (m[3] * q[0] + m[4] * q[1] + m[5]) / d]; };
  const gradi = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
  const casi = [
    ['verticali che convergono in alto', G.geoPredefinita(), [[-900, 800], [-700, -800]], [[900, 800], [700, -800]], 'v'],
    ['verticali che convergono in basso, inclinate', G.geoPredefinita(), [[-600, -800], [-380, 800]], [[700, -800], [560, 800]], 'v'],
    ['orizzontali che convergono a destra', G.geoPredefinita(), [[-1200, -700], [1200, -500]], [[-1200, 700], [1200, 520]], 'o'],
    ['verticali, partendo da una foto già ruotata e corretta', { ...G.geoPredefinita(), angolo: 4, po: 25, pv: 10 }, [[-900, 800], [-760, -800]], [[900, 800], [690, -800]], 'v'],
  ];
  for (const [nome, geo, s1, s2, verso] of casi) test(`prospettiva da due linee: ${nome}`, () => {
    // Le linee sono date sull'immagine orientata; allo strumento arrivano come le vede chi guarda, nella posa di partenza.
    const r = s => [...avanti(geo, s[0]), ...avanti(geo, s[1])];
    const esito = G.prospettivaDaLinee(geo, W, H, r(s1), r(s2));
    assert.ok(esito && !esito.fuoriScala); assert.equal(esito.verticali, verso === 'v');
    for (const s of [s1, s2]) {
      let a = gradi(avanti(esito.geo, s[0]), avanti(esito.geo, s[1]));
      a = ((((a + 45) % 90) + 90) % 90) - 45;
      assert.ok(Math.abs(a) < 0.35, `${nome}: scarto ${a.toFixed(3)}°`);       // pv e po sono interi: resta un piccolo scarto
    }
    if (verso === 'v') assert.equal(esito.geo.po || 0, geo.po || 0); else assert.equal(esito.geo.pv || 0, geo.pv || 0);
  });
  test('prospettiva da due linee: linee già parallele non cambiano la prospettiva', () => {
    const e = G.prospettivaDaLinee(G.geoPredefinita(), W, H, [-500, -800, -500, 800], [500, -800, 500, 800]);
    assert.ok(e); assert.equal(e.geo.pv || 0, 0); assert.ok(Math.abs(e.geo.angolo) < 1e-6);
  });
  test('prospettiva da due linee: una convergenza eccessiva viene segnalata', () => {
    const e = G.prospettivaDaLinee(G.geoPredefinita(), W, H, [-1400, 900, -200, -900], [1400, 900, 200, -900]);
    assert.ok(e && e.fuoriScala); assert.ok(Math.abs(e.geo.pv) === 100);
  });
}
