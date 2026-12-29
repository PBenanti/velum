// Test delle coordinate delle guide. Si eseguono con: node --test tests/overlays.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { genera, guidaPredefinita, TIPI, PHI, RADICI, FORMATI, occhi, nodi, aggancia, tagliaRetta } from '../js/overlays.js';

const FORMATI_PROVA = { '3:2': [1500, 1000], '4:5': [800, 1000], '1:1': [1000, 1000], '16:9': [1600, 900], '2:3': [1000, 1500] };
const box = ([w, h], x = 37, y = 11) => ({ x, y, w, h });
const vicino = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b)), `${a} ≠ ${b}`);
const G = (id, extra = {}) => ({ ...guidaPredefinita(id), ...extra });
const linee = e => e.prim.filter(p => p.t === 'l');
const archi = e => e.prim.filter(p => p.t === 'a');
const perpendicolari = (a, b) => vicino(((a.x2 - a.x1) * (b.x2 - b.x1) + (a.y2 - a.y1) * (b.y2 - b.y1)) / 1e6, 0, 1e-9);

function punti(e) {
  const out = [];
  for (const p of e.prim) {
    if (p.t === 'l' || p.t === 'a') out.push([p.x1, p.y1], [p.x2, p.y2]);
    else if (p.t === 'r') out.push([p.x, p.y], [p.x + p.w, p.y + p.h]);
    else out.push([p.x, p.y]);
  }
  return out;
}

for (const [nome, dim] of Object.entries(FORMATI_PROVA)) {
  const b = box(dim), [w, h] = dim;

  test(`${nome}: ogni guida resta nel riquadro, con numeri finiti, in ogni orientamento`, () => {
    for (const t of TIPI.filter(x => !x.importata)) for (const vera of [false, true]) for (const ruota of [false, true])
      for (const ribaltaO of [false, true]) for (const ribaltaV of [false, true]) {
        const e = genera(G(t.id, { vera, ruota, ribaltaO, ribaltaV, rombo: true, mediane: true }), b);
        assert.ok(e.prim.length > 0 || t.id === 'rabatment' || t.id === 'linee', `${t.id} vuota`);
        for (const [x, y] of punti(e)) {
          assert.ok(Number.isFinite(x) && Number.isFinite(y), `${t.id}: coordinata non finita`);
          assert.ok(x >= b.x - 1e-6 && x <= b.x + w + 1e-6 && y >= b.y - 1e-6 && y <= b.y + h + 1e-6, `${t.id}: punto fuori (${x}, ${y})`);
        }
      }
  });

  test(`${nome}: terzi, griglia phi e quinti alle frazioni giuste`, () => {
    const xs = id => [...new Set(linee(genera(G(id), b)).filter(l => l.x1 === l.x2).map(l => (l.x1 - b.x) / w))].sort();
    const ys = id => [...new Set(linee(genera(G(id), b)).filter(l => l.y1 === l.y2).map(l => (l.y1 - b.y) / h))].sort();
    [1 / 3, 2 / 3].forEach((f, i) => { vicino(xs('terzi')[i], f); vicino(ys('terzi')[i], f); });
    [1 / PHI ** 2, 1 / PHI].forEach((f, i) => { vicino(xs('phi')[i], f); vicino(ys('phi')[i], f); });
    assert.equal(xs('quinti').length, 4);
    vicino(xs('phi')[1] / xs('phi')[0], PHI);          // 1 : 0,618 : 1
  });

  test(`${nome}: triangoli aurei perpendicolari alla diagonale`, () => {
    const e = genera(G('triangoli'), b), [d, p1, p2] = linee(e);
    if (nome === '1:1') { assert.ok(e.degenere); return; }
    assert.ok(!e.degenere);
    perpendicolari(d, p1); perpendicolari(d, p2);
    // i piedi stanno sulla diagonale
    for (const p of [p1, p2]) vicino((p.x2 - d.x1) * (d.y2 - d.y1) - (p.y2 - d.y1) * (d.x2 - d.x1), 0, 1e-3);
  });

  test(`${nome}: simmetria dinamica, reciproche perpendicolari e rette per gli occhi`, () => {
    const e = genera(G('simmetria'), b), l = linee(e);
    assert.equal(l.length, 10);
    if (nome === '1:1') { assert.ok(e.degenere); return; }
    const [d1, d2, r1, r2, r3, r4] = l;
    perpendicolari(d2, r1); perpendicolari(d1, r2); perpendicolari(d1, r3); perpendicolari(d2, r4);
    const o = occhi(w, h);
    const vert = l.slice(6).filter(s => s.x1 === s.x2).map(s => s.x1 - b.x).sort((a, c) => a - c);
    const oriz = l.slice(6).filter(s => s.y1 === s.y2).map(s => s.y1 - b.y).sort((a, c) => a - c);
    [...o.x].sort((a, c) => a - c).forEach((x, i) => vicino(vert[i], x));
    [...o.y].sort((a, c) => a - c).forEach((y, i) => vicino(oriz[i], y));
    // l'occhio sta sulla diagonale d2 (dal basso a sinistra all'alto a destra)
    const ex = Math.min(...o.x), ey = Math.max(...o.y);
    vicino(ey, h - ex * h / w, 1e-6);
  });

  test(`${nome}: armatura armonica, dieci linee di base dagli angoli ai punti medi`, () => {
    const l = linee(genera(G('armatura'), b));
    assert.equal(l.length, 10);
    assert.equal(linee(genera(G('armatura', { rombo: true }), b)).length, 14);
    assert.equal(linee(genera(G('armatura', { rombo: true, mediane: true }), b)).length, 16);
    for (const s of l.slice(2)) {
      const angolo = (s.x1 === b.x || s.x1 === b.x + w) && (s.y1 === b.y || s.y1 === b.y + h);
      const medio = quasiMeta(s.x2 - b.x, w) !== quasiMeta(s.y2 - b.y, h);
      assert.ok(angolo && medio);
    }
  });

  test(`${nome}: spirale aurea continua, circolare in proporzione vera`, () => {
    for (const ruota of [false, true]) for (const vera of [false, true]) {
      const e = genera(G('spirale', { vera, ruota }), b), a = archi(e);
      assert.equal(a.length, 9);
      for (let i = 1; i < a.length; i++) { vicino(a[i].x1, a[i - 1].x2, 1e-9); vicino(a[i].y1, a[i - 1].y2, 1e-9); }
      for (let i = 1; i < a.length; i++) assert.ok(a[i].rx < a[i - 1].rx);     // si stringe
      if (vera) {
        for (const q of a) vicino(q.rx, q.ry, 1e-9);
        const r = e.interno.w / e.interno.h;
        vicino(Math.max(r, 1 / r), PHI, 1e-9);
        vicino(a[1].rx / a[0].rx, 1 / PHI, 1e-9);
      } else {
        // adattata: il primo arco parte da un angolo del riquadro
        assert.ok([b.x, b.x + w].some(x => Math.abs(x - a[0].x1) < 1e-6) && [b.y, b.y + h].some(y => Math.abs(y - a[0].y1) < 1e-6));
      }
    }
  });

  test(`${nome}: rettangoli radice con la proporzione giusta e reciproche perpendicolari`, () => {
    for (const [chiave, def] of Object.entries(RADICI)) {
      const e = genera(G('radice', { vera: true, radice: chiave }), b);
      const r = e.interno.w / e.interno.h;
      vicino(Math.max(r, 1 / r), def.r, 1e-9);
      const [d1, d2, r1] = linee(e);
      perpendicolari(d2, r1);        // nel rettangolo vero la reciproca è perpendicolare
    }
  });

  test(`${nome}: formati sovrapposti centrati e con la proporzione dichiarata`, () => {
    const e = genera(G('formati', { formati: Object.keys(FORMATI) }), b);
    const rett = e.prim.filter(p => p.t === 'r');
    assert.equal(rett.length, Object.keys(FORMATI).length);
    rett.forEach((q, i) => {
      const atteso = Object.values(FORMATI)[i], r = q.w / q.h;
      vicino(h > w ? 1 / r : r, atteso, 1e-9);
      vicino(q.x + q.w / 2, b.x + w / 2); vicino(q.y + q.h / 2, b.y + h / 2);
      assert.ok(Math.abs(q.w - w) < 1e-6 || Math.abs(q.h - h) < 1e-6);   // il più grande possibile
    });
  });
}

function quasiMeta(v, lato) { return Math.abs(v - lato / 2) < 1e-6; }

test('3:2: il ribaltamento del quadrato coincide con i terzi verticali', () => {
  const b = box([1500, 1000]);
  const xs = linee(genera(G('rabatment'), b)).map(l => l.x1 - b.x).sort((a, c) => a - c);
  vicino(xs[0], 500); vicino(xs[1], 1000);
});

test('1:1: le guide che degenerano lo dichiarano', () => {
  const b = box([1000, 1000]);
  for (const id of ['triangoli', 'simmetria', 'metodo-diagonale', 'rabatment']) assert.ok(genera(G(id), b).degenere, id);
  for (const id of ['terzi', 'spirale', 'armatura', 'formati']) assert.ok(!genera(G(id), b).degenere, id);
});

test('i ribaltamenti sono involuzioni e scambiano i lati', () => {
  const b = box([1500, 1000]);
  const a = genera(G('triangoli'), b), o = genera(G('triangoli', { ribaltaO: true }), b);
  vicino(o.prim[0].x1 - b.x, 1500 - (a.prim[0].x1 - b.x));
  const s = archi(genera(G('spirale'), b))[0], sr = archi(genera(G('spirale', { ribaltaO: true }), b))[0];
  assert.equal(sr.sweep, 1 - s.sweep);
  const s2 = archi(genera(G('spirale', { ribaltaO: true, ribaltaV: true }), b))[0];
  assert.equal(s2.sweep, s.sweep);
});

test('riquadro vuoto: nessuna primitiva e nessun errore', () => {
  for (const t of TIPI) assert.equal(genera(G(t.id), { x: 0, y: 0, w: 0, h: 0 }).prim.length, 0);
});

test('punto di fuga: ogni raggio passa per il punto e resta nel riquadro', () => {
  const b = box([1500, 1000]);
  const e = genera(G('fuga', { punti: [{ x: 0.3, y: 0.6 }], raggi: 12 }), b), l = linee(e);
  assert.equal(l.length, 12);
  const px = b.x + 450, py = b.y + 600;
  for (const s of l) vicino((px - s.x1) * (s.y2 - s.y1) - (py - s.y1) * (s.x2 - s.x1), 0, 1e-3);
  // punto fuori dal riquadro: i raggi che lo attraversano si vedono comunque, tagliati al bordo
  const f = genera(G('fuga', { punti: [{ x: 1.4, y: 0.5 }], raggi: 12 }), b);
  assert.ok(linee(f).length > 0 && linee(f).length < 12);
  assert.equal(linee(genera(G('fuga', { punti: [{ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 }], raggi: 8 }), b)).length, 16);
});

test('orizzonte: passa per la quota al centro con l\'inclinazione data', () => {
  const b = box([1600, 900]);
  const [s] = linee(genera(G('orizzonte', { quota: 0.4, inclinazione: 0 }), b));
  vicino(s.y1, b.y + 360); vicino(s.y2, b.y + 360); vicino(Math.abs(s.x2 - s.x1), 1600);
  const e = genera(G('orizzonte', { quota: 0.4, inclinazione: 10 }), b), [t] = linee(e);
  vicino(Math.abs((t.y2 - t.y1) / (t.x2 - t.x1)), Math.tan(10 * Math.PI / 180), 1e-9);
  vicino((b.x + 800 - t.x1) * (t.y2 - t.y1) - (b.y + 360 - t.y1) * (t.x2 - t.x1), 0, 1e-3);
  assert.ok(e.prim.some(p => p.t === 'x' && p.testo === '10,0°'));
});

test('linee libere: coordinate normalizzate, limitate al riquadro', () => {
  const b = box([1000, 500]);
  const l = linee(genera(G('linee', { segmenti: [{ x1: 0.1, y1: 0.2, x2: 0.9, y2: 0.8 }, { x1: -3, y1: 0.5, x2: 7, y2: 0.5 }] }), b));
  vicino(l[0].x1, b.x + 100); vicino(l[0].y2, b.y + 400); vicino(l[1].x1, b.x); vicino(l[1].x2, b.x + 1000);
});

test('aggancio: i terzi hanno quattro incroci, e il punto vicino vi si aggancia', () => {
  const b = { x: 0, y: 0, w: 900, h: 600 };
  const n = nodi(genera(G('terzi'), b).prim);
  const incroci = n.filter(([x, y]) => x > 1 && x < 899 && y > 1 && y < 599);
  assert.equal(incroci.length, 4);
  const [x, y, ok] = aggancia(305, 196, n, 10); assert.ok(ok); vicino(x, 300); vicino(y, 200);
  assert.equal(aggancia(450, 300, n, 10)[2], false);
  assert.equal(tagliaRetta(-50, 300, 0, 1, 900, 600), null);
});

test('simmetria dinamica estesa: sei linee in più, nei punti giusti', () => {
  for (const [w, h] of [[1500, 1000], [1000, 1500], [1600, 900]]) {
    const b = { x: 10, y: 20, w, h }, g = { ...guidaPredefinita('simmetria', '#fff'), estesa: true };
    const e = genera(g, b), l = e.prim.filter(q => q.t === 'l');
    assert.equal(l.length, 16);
    const lungo = Math.max(w, h), corto = Math.min(w, h), s = corto * corto / lungo, t = corto * s / lungo;
    const vert = l.slice(10).filter(q => q.x1 === q.x2).map(q => q.x1 - b.x).sort((a, c) => a - c);
    const oriz = l.slice(10).filter(q => q.y1 === q.y2).map(q => q.y1 - b.y).sort((a, c) => a - c);
    const attesi = (lato, a) => [a, lato / 2, lato - a].sort((p, q) => p - q);
    const [lv, lo] = w > h ? [attesi(w, s), attesi(h, t)] : [attesi(w, t), attesi(h, s)];
    vert.forEach((x, i) => assert.ok(Math.abs(x - lv[i]) < 1e-6)); oriz.forEach((y, i) => assert.ok(Math.abs(y - lo[i]) < 1e-6));
    // il lato del rettangolo reciproco passa per il piede di una reciproca sul bordo
    const piedi = l.slice(2, 6).map(q => (w > h ? q.x2 - b.x : q.y2 - b.y));
    assert.ok(piedi.some(p => Math.abs(p - s) < 1e-6));
    assert.equal(genera(g, b).passi.totale, 7);
  }
  assert.equal(genera({ ...guidaPredefinita('simmetria', '#fff'), estesa: true }, { x: 0, y: 0, w: 900, h: 900 }).prim.filter(q => q.t === 'l').length, 10);
});
