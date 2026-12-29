// Finestra di proiezione: solo immagine, guide, annotazioni e puntatore.
// Riceve tutto dalla finestra principale attraverso un canale tra finestre della stessa app.
import { disegnaVariante, disegnaAnnotazioni, dimensioniVariante } from './resa.js';
import { vistaValida, FILTRI_SVG } from './aspetto.js';
import * as importate from './importate.js';
importate.carica().then(() => ridisegna());
document.body.insertAdjacentHTML('beforeend', FILTRI_SVG);

const tela = document.getElementById('tela'), ctx = tela.getContext('2d');
const attesa = document.getElementById('attesa'), avviso = document.getElementById('avviso');
const canale = new BroadcastChannel('velum-proiezione');
let img = null;        // { id, bitmap, w, h }
let stato = null;      // ultimo stato ricevuto
let puntatore = null;  // { x, y } normalizzato, oppure null
let richiesto = false;
const SFONDI = { nero: '#000000', grigio: '#404040', chiaro: '#8a8a8a' };

canale.onmessage = e => {
  const m = e.data; if (!m || typeof m !== 'object') return;
  if (m.tipo === 'immagine') { if (img && img.bitmap && img.bitmap.close) img.bitmap.close(); img = { id: m.id, bitmap: m.bitmap, w: m.w, h: m.h }; ridisegna(); }
  else if (m.tipo === 'stato') {
    stato = m.stato; puntatore = null; ridisegna();
    // Un disegno importato dopo l'apertura di questa finestra: lo si va a prendere nell'archivio comune.
    const manca = (stato.guide || []).some(g => g.tipo === 'immagine' && g.immagine && !importate.trova(g.immagine));
    if (manca) importate.carica(true).then(() => ridisegna());
  }
  else if (m.tipo === 'puntatore') { puntatore = m.visibile ? { x: m.x, y: m.y } : null; ridisegna(); }
  else if (m.tipo === 'vuota') { img = null; stato = null; ridisegna(); }
  else if (m.tipo === 'chi-c-e') canale.postMessage({ tipo: 'pronto', ha: img ? img.id : null });
  else if (m.tipo === 'chiudi') window.close();
};
canale.postMessage({ tipo: 'pronto', ha: null });
addEventListener('pagehide', () => canale.postMessage({ tipo: 'chiusa' }));

function ridisegna() { if (richiesto) return; richiesto = true; requestAnimationFrame(() => { richiesto = false; disegna(); }); }

function disegna() {
  const dpr = window.devicePixelRatio || 1, W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
  if (tela.width !== W || tela.height !== H) { tela.width = W; tela.height = H; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const nero = stato && stato.nero;
  ctx.fillStyle = nero ? '#000' : (SFONDI[stato && stato.sfondo] || '#000');
  ctx.fillRect(0, 0, W, H);
  const pronta = !!(img && stato && stato.fotoId === img.id);
  attesa.hidden = pronta || !!nero || !!(img && stato);
  if (nero || !pronta) return;

  const s = stato, fattore = dpr * (+s.spessore || 1);
  let celle;
  if (s.vista === 'prima-dopo') celle = [{ variante: { nome: 'Originale' }, etichetta: 'Prima' }, { variante: s.variante, guide: s.guide, annot: s.annotazioni, etichetta: 'Dopo', attiva: true }];
  else if (s.vista === 'varianti' && Array.isArray(s.varianti) && s.varianti.length > 1) celle = s.varianti.slice(0, 4).map(v => ({ variante: v, guide: v.guide, etichetta: v.nome }));
  else celle = [{ variante: s.variante, guide: s.guide, annot: s.annotazioni, attiva: true }];

  const n = celle.length, colonne = n === 1 ? 1 : 2, righe = Math.ceil(n / colonne);
  const spazio = n === 1 ? 0 : Math.round(16 * dpr), bordo = Math.round(Math.min(W, H) * 0.012), sotto = n === 1 ? 0 : Math.round(34 * dpr);
  const cw = (W - 2 * bordo - spazio * (colonne - 1)) / colonne, ch = (H - 2 * bordo - spazio * (righe - 1)) / righe - sotto;
  celle.forEach((c, i) => {
    const d = dimensioniVariante(c.variante, img.w, img.h), k = Math.min(cw / d.w, ch / d.h);
    const larg = Math.max(1, Math.round(d.w * k)), alt = Math.max(1, Math.round(d.h * k));
    const cx = bordo + (i % colonne) * (cw + spazio), cy = bordo + Math.floor(i / colonne) * (ch + sotto + spazio);
    const dx = Math.round(cx + (cw - larg) / 2), dy = Math.round(cy + (ch - alt) / 2);
    disegnaVariante(ctx, img.bitmap, c.variante, img.w, img.h, larg, alt, { dx, dy, guide: s.guideVisibili && c.guide ? c.guide : null, alone: s.alone, fattore, vista: vistaValida(s.analisi) === 'normale' ? null : vistaValida(s.analisi) });
    if (c.annot) disegnaAnnotazioni(ctx, c.annot, larg, alt, fattore, dx, dy);
    if (c.etichetta) {
      ctx.fillStyle = '#e8e2da'; ctx.font = `${Math.round(18 * dpr)}px system-ui, "Segoe UI", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(c.etichetta, cx + cw / 2, dy + alt + Math.round(8 * dpr));
    }
    if (c.attiva && puntatore && s.puntatore) {
      const px = dx + puntatore.x * larg, py = dy + puntatore.y * alt, r = 9 * dpr;
      ctx.beginPath(); ctx.arc(px, py, r * 2.2, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255, 60, 40, .28)'; ctx.fill();
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fillStyle = '#ff3c28'; ctx.fill();
      ctx.lineWidth = 2 * dpr; ctx.strokeStyle = '#fff'; ctx.stroke();
    }
  });
  if (s.didascalia) {
    ctx.font = `${Math.round(16 * dpr)}px system-ui, "Segoe UI", sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.lineWidth = 4 * dpr; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(s.didascalia, 14 * dpr, H - 12 * dpr);
    ctx.fillStyle = '#f5efe6'; ctx.fillText(s.didascalia, 14 * dpr, H - 12 * dpr);
  }
}

// ---------- Schermo intero ----------
function pieno() { if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); }
addEventListener('click', pieno);
addEventListener('keydown', e => { if (e.key === 'f' || e.key === 'F') pieno(); });
document.addEventListener('fullscreenchange', () => { avviso.hidden = !!document.fullscreenElement; document.body.classList.toggle('pieno', !!document.fullscreenElement); });
addEventListener('resize', ridisegna);
ridisegna();

// Per le prove automatiche.
window.proiezione = { get stato() { return stato; }, get immagine() { return img && { id: img.id, w: img.w, h: img.h }; }, get puntatore() { return puntatore; } };
