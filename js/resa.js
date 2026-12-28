// Resa di una variante su un canvas 2D: serve al confronto affiancato e all'esportazione.
// Finché la trasformazione è affine (niente prospettiva) basta setTransform.
import * as G from './geometria.js';
import { genera, tracciato } from './overlays.js';

const coloreValido = c => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff');

// sorgente: ImageBitmap (anteprima o piena risoluzione); w, h: dimensioni reali dell'immagine.
// Restituisce le dimensioni del documento della variante, in pixel immagine.
export function dimensioniVariante(variante, w, h) {
  const v = G.vistaNormale(G.deserializza(variante, w, h), w, h);
  return { w: v.w, h: v.h };
}

export function disegnaVariante(ctx, sorgente, variante, w, h, larg, alt, opzioni = {}) {
  const v = G.vistaNormale(G.deserializza(variante, w, h), w, h);
  const s = larg / v.w, k = w / sorgente.width, H = v.H, dx = opzioni.dx || 0, dy = opzioni.dy || 0;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.beginPath(); ctx.rect(dx, dy, larg, alt); ctx.clip();        // nulla esce dal riquadro della variante
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.setTransform(s * H[0] * k, s * H[3] * k, s * H[1] * k, s * H[4] * k, s * H[2] + dx, s * H[5] + dy);
  ctx.drawImage(sorgente, 0, 0);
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
