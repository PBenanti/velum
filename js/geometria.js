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
export const geoPredefinita = () => ({ k: 0, specchio: false, angolo: 0, ritaglio: null, formato: 'originale', verticale: null, regola: regolaNeutra() });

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

// Il rettangolo c sta dentro l'immagine orientata (ow x oh) ruotata di «angolo»?
export function contenuto(c, angolo, ow, oh, eps = 1e-6) {
  const co = Math.cos(-angolo * RAD), si = Math.sin(-angolo * RAD);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const x = c.cx + sx * c.w / 2, y = c.cy + sy * c.h / 2;
    const u = co * x - si * y, v = si * x + co * y;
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
  const c = Math.abs(Math.cos(angolo * RAD)), s = Math.abs(Math.sin(angolo * RAD));
  return [ow * c + oh * s, ow * s + oh * c];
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
  return inscritto(proporzione(geo, w, h) || ow / oh, geo.angolo, ow, oh);
}

export function eIdentita(geo) {
  return !geo.k && !geo.specchio && Math.abs(geo.angolo) < 1e-9 && !geo.ritaglio && (geo.formato === 'originale' || geo.formato === 'libero') && eNeutra(geo.regola);
}

// Matrici per il visore. Restituiscono { H, w, h } con le dimensioni del documento.
export function vistaNormale(geo, w, h) {
  const c = ritaglioEffettivo(geo, w, h);
  const H = per(T(-(c.cx - c.w / 2), -(c.cy - c.h / 2)), per(rot(geo.angolo), matriceOrientata(w, h, geo.k, geo.specchio)));
  return { H, w: c.w, h: c.h };
}
export function vistaModifica(geo, w, h) {
  const [ow, oh] = dimOrientata(w, h, geo.k), [bw, bh] = ingombro(geo.angolo, ow, oh);
  const H = per(T(bw / 2, bh / 2), per(rot(geo.angolo), matriceOrientata(w, h, geo.k, geo.specchio)));
  return { H, w: bw, h: bh };
}

// ---------- Operazioni ----------
export function conAngolo(geo, angolo, w, h) {
  const g = { ...geo, angolo: Math.max(-45, Math.min(45, angolo)) };
  if (g.ritaglio) { const [ow, oh] = dimOrientata(w, h, g.k); g.ritaglio = stringi(g.ritaglio, g.angolo, ow, oh); }
  return g;
}
export function ruota90(geo, senso) {
  const g = { ...geo, k: (geo.k + senso + 4) % 4 };
  if (geo.ritaglio) {
    const c = geo.ritaglio;
    g.ritaglio = senso > 0 ? { cx: -c.cy, cy: c.cx, w: c.h, h: c.w } : { cx: c.cy, cy: -c.cx, w: c.h, h: c.w };
  }
  if (geo.verticale !== null && geo.verticale !== undefined) g.verticale = !geo.verticale;
  return g;
}
export function specchia(geo, asse) {
  // Specchio orizzontale dell'immagine così come appare; quello verticale è lo stesso più mezzo giro.
  let g = { ...geo, specchio: !geo.specchio, k: (4 - geo.k) % 4, angolo: -geo.angolo || 0 };
  if (geo.ritaglio) g.ritaglio = { ...geo.ritaglio, cx: -geo.ritaglio.cx };
  if (asse === 'v') { g.k = (g.k + 2) % 4; if (g.ritaglio) g.ritaglio = { ...g.ritaglio, cx: -g.ritaglio.cx, cy: -g.ritaglio.cy }; }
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
    g.ritaglio = stringi(cand, g.angolo, ow, oh);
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
  const [ow, oh] = dimOrientata(w, h, g.k), r = o.ritaglio;
  if (r && typeof r === 'object' && num(r.l) > 0 && num(r.a) > 0) {
    g.ritaglio = stringi({ cx: num(r.cx) * ow, cy: num(r.cy) * oh, w: num(r.l) * ow, h: num(r.a) * oh }, g.angolo, ow, oh);
  }
  return g;
}
