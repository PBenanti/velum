// Resa di una variante su un canvas 2D: serve al confronto affiancato e all'esportazione.
// Finché la trasformazione è affine (niente prospettiva) basta setTransform.
import * as G from './geometria.js';
import { genera, tracciato } from './overlays.js';
import { filtroRegola, filtroVista, vistaSfocata } from './aspetto.js';
import { trova as disegnoImportato } from './importate.js';

const coloreValido = c => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff');

// sorgente: ImageBitmap (anteprima o piena risoluzione); w, h: dimensioni reali dell'immagine.
// Restituisce le dimensioni del documento della variante, in pixel immagine.
export function dimensioniVariante(variante, w, h) {
  const v = G.vistaNormale(G.deserializza(variante, w, h), w, h);
  return { w: v.w, h: v.h };
}

// Disegna «sorgente» con la matrice 3x3 M (pixel della sorgente -> pixel della tela). Se M è affine basta una
// trasformazione; se è proiettiva (prospettiva) il canvas 2D non la sa fare, e la si approssima con una maglia di triangoli.
export function disegnaConMatrice(c, sorgente, M, filtro, lato) {
  const sw = sorgente.width, sh = sorgente.height;
  if (Math.abs(M[6]) < 1e-12 && Math.abs(M[7]) < 1e-12) {
    c.setTransform(M[0] / M[8], M[3] / M[8], M[1] / M[8], M[4] / M[8], M[2] / M[8], M[5] / M[8]);
    if (filtro) c.filter = filtro;
    c.drawImage(sorgente, 0, 0);
    if (filtro) c.filter = 'none';
    return 0;
  }
  const n = Math.max(12, Math.min(48, Math.round(lato / 110)));
  const P = (x, y) => { const d = M[6] * x + M[7] * y + M[8]; return [(M[0] * x + M[1] * y + M[2]) / d, (M[3] * x + M[4] * y + M[5]) / d]; };
  const punti = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) punti.push(P(sw * i / n, sh * j / n));
  if (filtro) c.filter = filtro;
  const triangolo = (s0, s1, s2, d0, d1, d2) => {
    // Trasformazione affine che porta i tre vertici della sorgente sui tre della tela.
    const den = (s1[0] - s0[0]) * (s2[1] - s0[1]) - (s2[0] - s0[0]) * (s1[1] - s0[1]);
    if (Math.abs(den) < 1e-9) return;
    const a = ((d1[0] - d0[0]) * (s2[1] - s0[1]) - (d2[0] - d0[0]) * (s1[1] - s0[1])) / den, b = ((d2[0] - d0[0]) * (s1[0] - s0[0]) - (d1[0] - d0[0]) * (s2[0] - s0[0])) / den;
    const cc = ((d1[1] - d0[1]) * (s2[1] - s0[1]) - (d2[1] - d0[1]) * (s1[1] - s0[1])) / den, d = ((d2[1] - d0[1]) * (s1[0] - s0[0]) - (d1[1] - d0[1]) * (s2[0] - s0[0])) / den;
    // Il triangolo si allarga di un paio di pixel: i bordi sfumati di due triangoli vicini, sommati, lascerebbero una riga sottile.
    const gx = (d0[0] + d1[0] + d2[0]) / 3, gy = (d0[1] + d1[1] + d2[1]) / 3;
    const fuori = p => { const vx = p[0] - gx, vy = p[1] - gy, l = Math.hypot(vx, vy) || 1; return [p[0] + vx / l * 2, p[1] + vy / l * 2]; };
    const [e0, e1, e2] = [fuori(d0), fuori(d1), fuori(d2)];
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.beginPath(); c.moveTo(e0[0], e0[1]); c.lineTo(e1[0], e1[1]); c.lineTo(e2[0], e2[1]); c.closePath(); c.clip();
    c.setTransform(a, cc, b, d, d0[0] - a * s0[0] - b * s0[1], d0[1] - cc * s0[0] - d * s0[1]);
    c.drawImage(sorgente, 0, 0);
    c.restore();
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const q = (ii, jj) => [sw * ii / n, sh * jj / n], k = (ii, jj) => punti[jj * (n + 1) + ii];
    triangolo(q(i, j), q(i + 1, j), q(i, j + 1), k(i, j), k(i + 1, j), k(i, j + 1));
    triangolo(q(i + 1, j + 1), q(i, j + 1), q(i + 1, j), k(i + 1, j + 1), k(i, j + 1), k(i + 1, j));
  }
  if (filtro) c.filter = 'none';
  return 2 * n * n;
}

export function disegnaVariante(ctx, sorgente, variante, w, h, larg, alt, opzioni = {}) {
  const geo = G.deserializza(variante, w, h), v = G.vistaNormale(geo, w, h);
  const fRegola = filtroRegola(geo.regola), fVista = opzioni.vista ? filtroVista(opzioni.vista, larg) : '';
  const filtro = [fRegola, fVista].filter(Boolean).join(' ');
  const s = larg / v.w, k = w / sorgente.width, H = v.H, dx = opzioni.dx || 0, dy = opzioni.dy || 0;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.beginPath(); ctx.rect(dx, dy, larg, alt); ctx.clip();        // nulla esce dal riquadro della variante
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  // dest = traslazione(dx, dy) · scala(s) · H · scala(k): vale anche quando H è proiettiva.
  const M = (f, ox, oy) => { const A = [f * s, 0, ox, 0, f * s, oy, 0, 0, 1]; const B = [H[0] * k, H[1] * k, H[2], H[3] * k, H[4] * k, H[5], H[6] * k, H[7] * k, H[8]]; const o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return o; };
  const proiettiva = Math.abs(H[6]) > 1e-12 || Math.abs(H[7]) > 1e-12;
  if (opzioni.vista && vistaSfocata(opzioni.vista)) {
    // La sfocatura mescolerebbe i bordi con lo sfondo: si lavora su una copia ridotta con i bordi prolungati.
    const f = Math.min(1, 640 / Math.max(larg, alt)), tw = Math.max(1, Math.round(larg * f)), th = Math.max(1, Math.round(alt * f));
    const pad = Math.ceil(larg * 0.012 * 3 * f) + 2, t = new OffscreenCanvas(tw + 2 * pad, th + 2 * pad), c = t.getContext('2d');
    c.save(); c.beginPath(); c.rect(pad, pad, tw, th); c.clip();
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    disegnaConMatrice(c, sorgente, M(f, pad, pad), fRegola, Math.max(tw, th)); c.restore();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(t, pad, pad, tw, 1, pad, 0, tw, pad);
    c.drawImage(t, pad, pad + th - 1, tw, 1, pad, pad + th, tw, pad);
    c.drawImage(t, pad, 0, 1, th + 2 * pad, 0, 0, pad, th + 2 * pad);
    c.drawImage(t, pad + tw - 1, 0, 1, th + 2 * pad, pad + tw, 0, pad, th + 2 * pad);
    ctx.filter = fVista;
    ctx.drawImage(t, dx - pad / f, dy - pad / f, (tw + 2 * pad) / f, (th + 2 * pad) / f);
    ctx.filter = 'none';
  } else if (proiettiva && fVista) {
    // I filtri che guardano i punti vicini (contorni) vanno applicati all'immagine intera, non triangolo per triangolo.
    const t = new OffscreenCanvas(Math.max(1, Math.ceil(larg)), Math.max(1, Math.ceil(alt))), c = t.getContext('2d');
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    disegnaConMatrice(c, sorgente, M(1, 0, 0), fRegola, Math.max(larg, alt));
    ctx.filter = fVista; ctx.drawImage(t, dx, dy); ctx.filter = 'none';
  } else {
    disegnaConMatrice(ctx, sorgente, M(1, dx, dy), filtro, Math.max(larg, alt));
  }
  ctx.restore();
  if (opzioni.guide && opzioni.guide.length) disegnaGuide(ctx, opzioni.guide, larg, alt, opzioni.fattore || 1, opzioni.alone !== false, dx, dy);
}

export function disegnaGuide(ctx, guide, larg, alt, fattore = 1, alone = true, dx = 0, dy = 0) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const g of guide) {
    const e = genera(g, { x: dx, y: dy, w: larg, h: alt });
    const p = new Path2D(tracciato(e.prim)), c = coloreValido(g.colore), scuro = c.toLowerCase() === '#111111';
    const sp = Math.max(0.5, Math.min(8, +g.spessore || 1.5)) * fattore;
    ctx.globalAlpha = Math.max(0.05, Math.min(1, +g.opacita || 1));
    for (const q of e.prim) if (q.t === 'i') {
      const im = disegnoImportato(q.id); if (!im) continue;
      ctx.save(); ctx.translate(q.x + (q.so ? q.w : 0), q.y + (q.sv ? q.h : 0)); ctx.scale(q.so ? -1 : 1, q.sv ? -1 : 1);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(im.bitmap, 0, 0, q.w, q.h); ctx.restore();
    }
    if (alone) { ctx.strokeStyle = scuro ? 'rgba(255,255,255,.6)' : 'rgba(0,0,0,.55)'; ctx.lineWidth = sp + 2 * fattore; ctx.stroke(p); }
    ctx.strokeStyle = c; ctx.lineWidth = sp; ctx.stroke(p);
    ctx.font = `${Math.round(12 * fattore)}px system-ui, sans-serif`;
    for (const q of e.prim) if (q.t === 'x') {
      ctx.lineWidth = 3 * fattore; ctx.strokeStyle = scuro ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.7)';
      ctx.strokeText(q.testo, q.x, q.y); ctx.fillStyle = c; ctx.fillText(q.testo, q.x, q.y);
    }
  }
  ctx.restore();
}

// Tratti a mano libera, in coordinate normalizzate sul riquadro della variante.
export function disegnaAnnotazioni(ctx, annotazioni, larg, alt, fattore = 1, dx = 0, dy = 0) {
  if (!Array.isArray(annotazioni) || !annotazioni.length) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const t of annotazioni) {
    if (!t || !Array.isArray(t.punti) || t.punti.length < 2) continue;
    const p = new Path2D();
    t.punti.forEach(([x, y], i) => { const X = dx + x * larg, Y = dy + y * alt; if (i) p.lineTo(X, Y); else p.moveTo(X, Y); });
    ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = ((+t.spessore || 3) + 2) * fattore; ctx.stroke(p);
    ctx.strokeStyle = coloreValido(t.colore); ctx.lineWidth = (+t.spessore || 3) * fattore; ctx.stroke(p);
  }
  ctx.restore();
}
