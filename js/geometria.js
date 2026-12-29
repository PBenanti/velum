// Geometria dell'editing non distruttivo: orientamento, rotazione fine e ritaglio.
// Modulo puro, verificato da tests/geometria.test.mjs.
//
// Spazi di coordinate:
//   immagine    pixel del file, origine in alto a sinistra
//   «r»         dopo orientamento (passi di 90°, specchio) e rotazione fine, origine al centro dell'immagine
//   documento   ciò che il visore mostra: il ritaglio (vista normale) o l'ingombro dell'immagine ruotata (modifica)
// Il ritaglio è un rettangolo con i lati paralleli allo schermo nello spazio «r»: { cx, cy, w, h }.
import { per } from './viewer.js';

const RAD = Math.PI / 180;
export const FORMATI_RITAGLIO = {
  'libero': null, 'originale': 0, '1:1': 1, '5:4': 5 / 4, '4:3': 4 / 3, '√2': Math.SQRT2,
  '3:2': 3 / 2, '16:9': 16 / 9, 'φ': (1 + Math.sqrt(5)) / 2,
};

import { regolaNeutra, regolaValida, eNeutra } from './aspetto.js';
export const geoPredefinita = () => ({ k: 0, specchio: false, angolo: 0, ritaglio: null, formato: 'originale', verticale: null, regola: regolaNeutra(), pv: 0, po: 0 });

export const dimOrientata = (w, h, k) => (k % 2 ? [h, w] : [w, h]);

const T = (x, y) => [1, 0, x, 0, 1, y, 0, 0, 1];
export function rot(gradi) { const c = Math.cos(gradi * RAD), s = Math.sin(gradi * RAD); return [c, -s, 0, s, c, 0, 0, 0, 1]; }

// Immagine -> coordinate orientate, centrate nell'origine.
export function matriceOrientata(w, h, k, specchio) {
  let m = T(-w / 2, -h / 2);
  if (specchio) m = per([-1, 0, 0, 0, 1, 0, 0, 0, 1], m);
  for (let i = 0; i < ((k % 4) + 4) % 4; i++) m = per([0, -1, 0, 1, 0, 0, 0, 0, 1], m);   // 90° in senso orario
  return m;
}

// ---------- Prospettiva ----------
// La correzione prospettica è una deformazione proiettiva attorno al centro, applicata dopo l'orientamento e prima
// della rotazione fine: (u, v) -> (u, v) / (1 + a·u + b·v). «pv» e «po» vanno da −100 a 100.
const FORZA = 0.35;       // a ±100 un bordo si allarga o si stringe del 35% circa
// La «posa» è ciò che serve per sapere dove cade l'immagine: l'angolo da solo, oppure angolo e prospettiva.
export function posa(geo, w, h) {
  if (!geo.pv && !geo.po) return geo.angolo;
  const [ow, oh] = dimOrientata(w, h, geo.k);
  return { angolo: geo.angolo, a: (geo.po / 100) * FORZA / (ow / 2), b: (geo.pv / 100) * FORZA / (oh / 2) };
}
const angoloDi = p => (typeof p === 'number' ? p : p.angolo);
const prospettica = p => typeof p !== 'number' && (p.a || p.b);
// Immagine orientata -> spazio «r».
export function matricePosa(p) {
  const r = rot(angoloDi(p));
  return prospettica(p) ? per(r, [1, 0, 0, 0, 1, 0, p.a, p.b, 1]) : r;
}

// Il rettangolo c sta dentro l'immagine orientata (ow x oh) nella posa data (un angolo, oppure angolo e prospettiva)?
export function contenuto(c, posaOAngolo, ow, oh, eps = 1e-6) {
  const angolo = angoloDi(posaOAngolo), pr = prospettica(posaOAngolo) ? posaOAngolo : null;
  const co = Math.cos(-angolo * RAD), si = Math.sin(-angolo * RAD);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const x = c.cx + sx * c.w / 2, y = c.cy + sy * c.h / 2;
    let u = co * x - si * y, v = si * x + co * y;
    if (pr) { const den = 1 - pr.a * u - pr.b * v; if (den <= 1e-9) return false; u /= den; v /= den; }
    if (Math.abs(u) > ow / 2 + eps * ow || Math.abs(v) > oh / 2 + eps * oh) return false;
  }
  return true;
}

// Il più grande rettangolo di proporzione a (larghezza/altezza) centrato in (cx, cy).
export function inscritto(a, angolo, ow, oh, cx = 0, cy = 0) {
  let lo = 0, hi = 2 * Math.max(ow, oh);
  for (let i = 0; i < 50; i++) {
    const w = (lo + hi) / 2;
    if (contenuto({ cx, cy, w, h: w / a }, angolo, ow, oh, 0)) lo = w; else hi = w;
  }
  return { cx, cy, w: lo, h: lo / a };
}

// Avanza da un rettangolo valido verso il candidato finché resta dentro l'immagine.
export function verso(da, a, angolo, ow, oh) {
  if (contenuto(a, angolo, ow, oh)) return a;
  const mix = t => ({ cx: da.cx + (a.cx - da.cx) * t, cy: da.cy + (a.cy - da.cy) * t, w: da.w + (a.w - da.w) * t, h: da.h + (a.h - da.h) * t });
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (contenuto(mix(m), angolo, ow, oh, 0)) lo = m; else hi = m; }
  return mix(lo);
}

// Riduce il rettangolo attorno al suo centro finché sta dentro; se il centro è fuori, riparte dal centro dell'immagine.
export function stringi(c, angolo, ow, oh) {
  if (contenuto(c, angolo, ow, oh)) return c;
  const punto = { cx: c.cx, cy: c.cy, w: 0, h: 0 };
  if (!contenuto(punto, angolo, ow, oh)) return inscritto(c.w / c.h, angolo, ow, oh);
  return verso(punto, c, angolo, ow, oh);
}

export function ingombro(angolo, ow, oh) {
  if (prospettica(angolo)) {      // con la prospettiva l'immagine non è più un rettangolo: si prende il riquadro centrato che la contiene
    const m = matricePosa(angolo); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const u = sx * ow / 2, v = sy * oh / 2, d = m[6] * u + m[7] * v + m[8], x = (m[0] * u + m[1] * v) / d, y = (m[3] * u + m[4] * v) / d;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return [x1 - x0, y1 - y0, -x0, -y0];      // larghezza, altezza e posizione dell'origine dentro il riquadro
  }
  angolo = angoloDi(angolo);
  const c = Math.abs(Math.cos(angolo * RAD)), s = Math.abs(Math.sin(angolo * RAD)), bw = ow * c + oh * s, bh = ow * s + oh * c;
  return [bw, bh, bw / 2, bh / 2];
}

// Proporzione richiesta dal formato scelto, tenendo conto dell'orientamento verticale o orizzontale.
export function proporzione(geo, w, h) {
  const [ow, oh] = dimOrientata(w, h, geo.k);
  const f = FORMATI_RITAGLIO[geo.formato];
  if (f === null || f === undefined) return null;
  if (f === 0) return ow / oh;
  const verticale = geo.verticale === null || geo.verticale === undefined ? oh > ow : geo.verticale;
  return verticale ? 1 / f : f;
}

// Ritaglio effettivo: quello scelto, oppure il più grande possibile al centro.
export function ritaglioEffettivo(geo, w, h) {
  const [ow, oh] = dimOrientata(w, h, geo.k);
  if (geo.ritaglio) return geo.ritaglio;
  return inscritto(proporzione(geo, w, h) || ow / oh, posa(geo, w, h), ow, oh);
}

export function eIdentita(geo) {
  return !geo.k && !geo.specchio && Math.abs(geo.angolo) < 1e-9 && !geo.ritaglio && (geo.formato === 'originale' || geo.formato === 'libero') && eNeutra(geo.regola) && !geo.pv && !geo.po;
}

// Matrici per il visore. Restituiscono { H, w, h } con le dimensioni del documento.
export function vistaNormale(geo, w, h) {
  const c = ritaglioEffettivo(geo, w, h);
  const H = per(T(-(c.cx - c.w / 2), -(c.cy - c.h / 2)), per(matricePosa(posa(geo, w, h)), matriceOrientata(w, h, geo.k, geo.specchio)));
  return { H, w: c.w, h: c.h };
}
export function vistaModifica(geo, w, h) {
  const [ow, oh] = dimOrientata(w, h, geo.k), p = posa(geo, w, h), [bw, bh, ox, oy] = ingombro(p, ow, oh);
  const H = per(T(ox, oy), per(matricePosa(p), matriceOrientata(w, h, geo.k, geo.specchio)));
  return { H, w: bw, h: bh };
}

// ---------- Operazioni ----------
export function conAngolo(geo, angolo, w, h) {
  const g = { ...geo, angolo: Math.max(-45, Math.min(45, angolo)) };
  if (g.ritaglio) { const [ow, oh] = dimOrientata(w, h, g.k); g.ritaglio = stringi(g.ritaglio, posa(g, w, h), ow, oh); }
  return g;
}
export function conProspettiva(geo, pv, po, w, h) {
  const lim = v => Math.max(-100, Math.min(100, Math.round(+v) || 0));
  const g = { ...geo, pv: lim(pv), po: lim(po) };
  if (g.ritaglio) { const [ow, oh] = dimOrientata(w, h, g.k); g.ritaglio = stringi(g.ritaglio, posa(g, w, h), ow, oh); }
  return g;
}
export function ruota90(geo, senso) {
  const g = { ...geo, k: (geo.k + senso + 4) % 4 };
  if (geo.ritaglio) {
    const c = geo.ritaglio;
    g.ritaglio = senso > 0 ? { cx: -c.cy, cy: c.cx, w: c.h, h: c.w } : { cx: c.cy, cy: -c.cx, w: c.h, h: c.w };
  }
  if (geo.verticale !== null && geo.verticale !== undefined) g.verticale = !geo.verticale;
  // La prospettiva gira con l'immagine: ciò che era verticale diventa orizzontale.
  if (geo.pv || geo.po) { g.po = senso > 0 ? -(geo.pv || 0) : (geo.pv || 0); g.pv = senso > 0 ? (geo.po || 0) : -(geo.po || 0); g.po = g.po || 0; g.pv = g.pv || 0; }
  return g;
}
export function specchia(geo, asse) {
  // Specchio orizzontale dell'immagine così come appare; quello verticale è lo stesso più mezzo giro.
  let g = { ...geo, specchio: !geo.specchio, k: (4 - geo.k) % 4, angolo: -geo.angolo || 0, po: -(geo.po || 0) || 0 };
  if (geo.ritaglio) g.ritaglio = { ...geo.ritaglio, cx: -geo.ritaglio.cx };
  if (asse === 'v') { g.po = -g.po || 0; g.pv = -(g.pv || 0) || 0; g.k = (g.k + 2) % 4; if (g.ritaglio) g.ritaglio = { ...g.ritaglio, cx: -g.ritaglio.cx, cy: -g.ritaglio.cy }; }
  return g;
}
export function conFormato(geo, formato, w, h, verticale = geo.verticale) {
  const g = { ...geo, formato, verticale };
  const a = proporzione(g, w, h);
  if (a && g.ritaglio) {
    const [ow, oh] = dimOrientata(w, h, g.k), c = g.ritaglio;
    // Si conserva il centro e, per quanto possibile, il lato più lungo.
    const lato = Math.max(c.w, c.h);
    const cand = a >= 1 ? { cx: c.cx, cy: c.cy, w: lato, h: lato / a } : { cx: c.cx, cy: c.cy, w: lato * a, h: lato };
    g.ritaglio = stringi(cand, posa(g, w, h), ow, oh);
  }
  return g;
}

// ---------- Ricetta su file: valori normalizzati sulle dimensioni orientate ----------
const arrot = v => Math.round(v * 1e6) / 1e6;
export function serializza(geo, w, h) {
  const [ow, oh] = dimOrientata(w, h, geo.k), c = geo.ritaglio;
  return {
    orientamento: geo.k * 90, specchio: !!geo.specchio, angolo: arrot(geo.angolo),
    ritaglio: c ? { cx: arrot(c.cx / ow), cy: arrot(c.cy / oh), l: arrot(c.w / ow), a: arrot(c.h / oh) } : null,
    formato: geo.formato, verticale: geo.verticale ?? null,
    prospettiva: geo.pv || geo.po ? { verticale: geo.pv || 0, orizzontale: geo.po || 0 } : null,
    regolazioni: eNeutra(geo.regola) ? null : { luminosita: geo.regola.l, contrasto: geo.regola.c, saturazione: geo.regola.s, biancoNero: !!geo.regola.bn },
  };
}
export function deserializza(o, w, h) {
  const g = geoPredefinita();
  if (!o || typeof o !== 'object') return g;
  const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
  g.k = ((Math.round(num(o.orientamento) / 90) % 4) + 4) % 4;
  g.specchio = !!o.specchio;
  g.angolo = Math.max(-45, Math.min(45, num(o.angolo)));
  if (typeof o.formato === 'string' && o.formato in FORMATI_RITAGLIO) g.formato = o.formato;
  g.verticale = typeof o.verticale === 'boolean' ? o.verticale : null;
  if (o.regolazioni && typeof o.regolazioni === 'object') g.regola = regolaValida({ l: o.regolazioni.luminosita, c: o.regolazioni.contrasto, s: o.regolazioni.saturazione, bn: o.regolazioni.biancoNero });
  if (o.prospettiva && typeof o.prospettiva === 'object') { g.pv = Math.max(-100, Math.min(100, Math.round(num(o.prospettiva.verticale)))); g.po = Math.max(-100, Math.min(100, Math.round(num(o.prospettiva.orizzontale)))); }
  const [ow, oh] = dimOrientata(w, h, g.k), r = o.ritaglio;
  if (r && typeof r === 'object' && num(r.l) > 0 && num(r.a) > 0) {
    g.ritaglio = stringi({ cx: num(r.cx) * ow, cy: num(r.cy) * oh, w: num(r.l) * ow, h: num(r.a) * oh }, posa(g, w, h), ow, oh);
  }
  return g;
}

// ---------- Prospettiva da due linee ----------
// Due linee tracciate sull'immagine che nella realtà sono parallele (due spigoli verticali, oppure due orizzontali).
// Ogni linea è [x1, y1, x2, y2] nello spazio «r» (quello della vista di modifica, con l'origine al centro).
// Restituisce la geometria in cui le due linee tornano parallele e in asse, oppure null se non si può.
export function prospettivaDaLinee(geo, w, h, l1, l2) {
  const [ow, oh] = dimOrientata(w, h, geo.k), p0 = posa(geo, w, h), ang = angoloDi(p0);
  const a0 = prospettica(p0) ? p0.a : 0, b0 = prospettica(p0) ? p0.b : 0;
  // Dallo spazio «r» all'immagine orientata: si toglie la rotazione, poi la deformazione.
  const co = Math.cos(-ang * RAD), si = Math.sin(-ang * RAD);
  const indietro = (x, y) => { let u = co * x - si * y, v = si * x + co * y; const d = 1 - a0 * u - b0 * v; if (d <= 1e-9) return null; return [u / d, v / d, 1]; };
  const P = [indietro(l1[0], l1[1]), indietro(l1[2], l1[3]), indietro(l2[0], l2[1]), indietro(l2[2], l2[3])];
  if (P.some(q => !q)) return null;
  const croce = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const V = croce(croce(P[0], P[1]), croce(P[2], P[3]));          // punto di fuga delle due linee, in coordinate omogenee
  const d1 = [P[1][0] - P[0][0], P[1][1] - P[0][1]], d2 = [P[3][0] - P[2][0], P[3][1] - P[2][1]];
  if (Math.hypot(...d1) < 1e-6 || Math.hypot(...d2) < 1e-6) return null;
  const verticali = Math.abs(d1[1]) + Math.abs(d2[1]) >= Math.abs(d1[0]) + Math.abs(d2[0]);
  // Dopo la deformazione il punto di fuga deve andare all'infinito: a·Vx + b·Vy + Vw = 0. Si corregge una sola delle due.
  let a = a0, b = b0;
  if (verticali) { if (Math.abs(V[1]) < 1e-12) return null; b = -(V[2] + a0 * V[0]) / V[1]; }
  else { if (Math.abs(V[0]) < 1e-12) return null; a = -(V[2] + b0 * V[1]) / V[0]; }
  const pv = Math.round(b * (oh / 2) / FORZA * 100), po = Math.round(a * (ow / 2) / FORZA * 100);
  const fuoriScala = Math.abs(pv) > 100 || Math.abs(po) > 100;
  const lim = v => Math.max(-100, Math.min(100, v));
  let g = conProspettiva(geo, lim(pv), lim(po), w, h);
  // Le linee, ora parallele, vanno anche messe in asse: si misura lo scarto medio e si ruota di conseguenza.
  const scarto = gg => {
    const pp = posa({ ...gg, angolo: 0 }, w, h), m = matricePosa(pp);
    const avanti = q => { const d = m[6] * q[0] + m[7] * q[1] + m[8]; return [(m[0] * q[0] + m[1] * q[1] + m[2]) / d, (m[3] * q[0] + m[4] * q[1] + m[5]) / d]; };
    const dev = (p, q) => { const A = avanti(p), B = avanti(q); let t = Math.atan2(B[1] - A[1], B[0] - A[0]) / RAD; return ((((t + 45) % 90) + 90) % 90) - 45; };
    return (dev(P[0], P[1]) + dev(P[2], P[3])) / 2;
  };
  const s = scarto(g);
  g = conAngolo(g, Math.max(-45, Math.min(45, -s)), w, h);
  return { geo: g, verticali, fuoriScala };
}
