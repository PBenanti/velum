// Esporta una lezione in PDF: una copertina e una pagina per foto, con la variante scelta, le guide, le annotazioni
// e, a richiesta, le note del docente. Ogni pagina è disegnata su una tela e inserita come immagine.
import { decodifica } from './decode.js';
import { dimensioniVariante, disegnaVariante, disegnaAnnotazioni } from './resa.js';
import { creaPdf } from './pdf.js';

const LARG = 1754, ALT = 1240;          // A4 orizzontale a 150 punti per pollice
const PT_L = 841.89, PT_A = 595.28, M = 70;
const CARATTERE = 'system-ui, "Segoe UI", Arial, sans-serif', TITOLI = 'Georgia, "Times New Roman", serif';

function aCapo(ctx, testo, larghezza) {
  const righe = [];
  for (const par of String(testo).split(/\r?\n/)) {
    let riga = '';
    for (const parola of par.split(/\s+/).filter(Boolean)) {
      const prova = riga ? riga + ' ' + parola : parola;
      if (ctx.measureText(prova).width > larghezza && riga) { righe.push(riga); riga = parola; } else riga = prova;
    }
    righe.push(riga);
  }
  return righe;
}
async function pagina(disegna) {
  const tela = new OffscreenCanvas(LARG, ALT), ctx = tela.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, LARG, ALT);
  await disegna(ctx);
  const blob = await tela.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), w: LARG, h: ALT, larghezza: PT_L, altezza: PT_A };
}
function intestazione(ctx, sinistra, destra) {
  ctx.fillStyle = '#555'; ctx.font = `24px ${CARATTERE}`; ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left'; ctx.fillText(sinistra, M, M - 14);
  ctx.textAlign = 'right'; ctx.fillText(destra, LARG - M, M - 14); ctx.textAlign = 'left';
  ctx.strokeStyle = '#ccc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(M, M); ctx.lineTo(LARG - M, M); ctx.stroke();
}

// lezione: { nome, voci: [{ percorso, variante }] }; voci: tutte le foto della cartella; leggiRicetta(voce) -> ricetta o null.
// opzioni: { guide, note, nomi, dati }. avanzamento(i, n) è chiamata prima di ogni foto. Restituisce { blob, pagine, mancanti }.
export async function esportaLezione({ lezione, voci, leggiRicetta, rigaScatto, opzioni = {}, avanzamento = () => {} }) {
  const o = { guide: true, note: false, nomi: true, dati: true, ...opzioni };
  // Le foto che non sono più nella cartella si saltano, e la numerazione conta solo quelle presenti.
  const presenti = lezione.voci.filter(x => voci.some(v => v.percorso === x.percorso));
  const pagine = [], mancanti = lezione.voci.filter(x => !presenti.includes(x)).map(x => x.percorso), n = presenti.length, oggi = new Date();
  pagine.push(await pagina(ctx => {
    ctx.fillStyle = '#111'; ctx.font = `84px ${TITOLI}`; ctx.textBaseline = 'alphabetic';
    const righe = aCapo(ctx, lezione.nome || 'Lezione', LARG - 2 * M - 200);
    let y = ALT / 2 - (righe.length - 1) * 50;
    for (const r of righe) { ctx.fillText(r, M + 100, y); y += 100; }
    ctx.fillStyle = '#555'; ctx.font = `30px ${CARATTERE}`;
    ctx.fillText(`${n} ${n === 1 ? 'fotografia' : 'fotografie'} · ${oggi.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })}`, M + 100, y + 10);
    ctx.fillStyle = '#999'; ctx.font = `22px ${CARATTERE}`; ctx.fillText('Preparata con Velum', M + 100, ALT - M);
  }));
  for (let i = 0; i < n; i++) {
    avanzamento(i + 1, n);
    const x = presenti[i], voce = voci.find(v => v.percorso === x.percorso);
    let dec = null, ricetta = null;
    try { dec = await decodifica(await voce.file()); ricetta = await leggiRicetta(voce); } catch { mancanti.push(x.percorso); if (dec) { dec.intera.close(); } continue; }
    const lista = ricetta && Array.isArray(ricetta.varianti) ? ricetta.varianti : [];
    const variante = lista[Math.max(0, Math.min(lista.length - 1, x.variante | 0))] || {};
    try {
      pagine.push(await pagina(ctx => {
        const nomeFoto = o.nomi ? voce.nome : `Foto ${i + 1}`;
        intestazione(ctx, lezione.nome || 'Lezione', `${i + 1} / ${n}`);
        // testo sotto la foto: prima si misura, poi si dà alla foto lo spazio che resta
        ctx.font = `24px ${CARATTERE}`;
        const didascalia = [nomeFoto, variante.nome && lista.length > 1 ? variante.nome : '', o.dati ? rigaScatto(voce) : ''].filter(Boolean).join('   ·   ');
        const note = o.note && variante.note ? aCapo(ctx, variante.note, LARG - 2 * M).slice(0, 9) : [];
        const sotto = 46 + (note.length ? 16 + note.length * 32 : 0);
        const areaY = M + 24, areaA = ALT - M - areaY - sotto, areaL = LARG - 2 * M;
        const d = dimensioniVariante(variante, dec.w, dec.h), s = Math.min(areaL / d.w, areaA / d.h);
        const larg = Math.round(d.w * s), alt = Math.round(d.h * s), dx = Math.round(M + (areaL - larg) / 2), dy = areaY;
        const guide = o.guide && Array.isArray(variante.guide) ? variante.guide : null;
        disegnaVariante(ctx, dec.anteprima, variante, dec.w, dec.h, larg, alt, { dx, dy, guide, alone: true, fattore: 1.8 });
        disegnaAnnotazioni(ctx, variante.annotazioni, larg, alt, 1.8, dx, dy);
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = 'none';
        ctx.strokeStyle = '#bbb'; ctx.lineWidth = 1; ctx.strokeRect(dx + 0.5, dy + 0.5, larg - 1, alt - 1);
        ctx.fillStyle = '#333'; ctx.font = `24px ${CARATTERE}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.fillText(didascalia, LARG / 2, dy + alt + 36, areaL); ctx.textAlign = 'left';
        if (note.length) { ctx.fillStyle = '#111'; let y = dy + alt + 36 + 44; for (const r of note) { ctx.fillText(r, M, y, areaL); y += 32; } }
      }));
    } finally { dec.intera.close(); if (dec.anteprima !== dec.intera) dec.anteprima.close(); }
  }
  const pdf = creaPdf(pagine, { titolo: lezione.nome || 'Lezione', autore: '', data: oggi });
  return { blob: new Blob([pdf], { type: 'application/pdf' }), pagine: pagine.length, mancanti };
}
