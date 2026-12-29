// Esportazione: la ricetta viene applicata all'immagine a piena risoluzione e salvata in un file nuovo.
import { dimensioniVariante, disegnaVariante } from './resa.js';

export const TIPI_FILE = {
  jpeg: { nome: 'JPEG', mime: 'image/jpeg', est: 'jpg' },
  png: { nome: 'PNG', mime: 'image/png', est: 'png' },
  webp: { nome: 'WebP', mime: 'image/webp', est: 'webp' },
  pdf: { nome: 'Documento PDF', mime: 'application/pdf', est: 'pdf' },
};
const LATO_MASSIMO = 16000;   // oltre questa misura i browser rifiutano il canvas

// Restituisce { blob, w, h }.
// opzioni: { tipo, qualita, latoLungo, guide, alone, larghezzaSchermo }
export async function rendi(intera, variante, w, h, opzioni = {}) {
  const d = dimensioniVariante(variante, w, h);
  let f = 1;
  const lungo = Math.max(d.w, d.h), chiesto = +opzioni.latoLungo;
  if (chiesto > 0 && chiesto < lungo) f = chiesto / lungo;
  if (lungo * f > LATO_MASSIMO) f = LATO_MASSIMO / lungo;
  const larg = Math.max(1, Math.round(d.w * f)), alt = Math.max(1, Math.round(d.h * f));
  const tela = new OffscreenCanvas(larg, alt), ctx = tela.getContext('2d');
  const tipo = TIPI_FILE[opzioni.tipo] || TIPI_FILE.jpeg;
  if (tipo.mime === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, larg, alt); }
  // Le guide impresse conservano lo spessore relativo che hanno sullo schermo.
  const fattore = opzioni.larghezzaSchermo > 0 ? Math.max(1, larg / opzioni.larghezzaSchermo) : 1;
  disegnaVariante(ctx, intera, variante, w, h, larg, alt, { guide: opzioni.guide || null, alone: opzioni.alone, fattore });
  const blob = await tela.convertToBlob({ type: tipo.mime, quality: Math.max(0.3, Math.min(1, +opzioni.qualita || 0.92)) });
  return { blob, w: larg, h: alt };
}

export function nomeFile(sorgente, nomeVariante, tipo, unica) {
  const base = sorgente.replace(/\.[^.]+$/, '');
  const coda = unica ? 'velum' : (nomeVariante || 'variante').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'variante';
  return `${base}-${coda}.${(TIPI_FILE[tipo] || TIPI_FILE.jpeg).est}`;
}

function scarica(blob, nome) {
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Salva un file chiedendo dove; ripiega sullo scaricamento. Restituisce il nome, o null se annullato.
export async function salvaUno(blob, nome, tipo) {
  const t = TIPI_FILE[tipo] || TIPI_FILE.jpeg;
  if ('showSaveFilePicker' in window) {
    try {
      const h = await window.showSaveFilePicker({ id: 'velum-esporta', suggestedName: nome, types: [{ description: t.nome, accept: { [t.mime]: ['.' + t.est] } }] });
      const s = await h.createWritable(); await s.write(blob); await s.close();
      return h.name;
    } catch (e) { if (e.name === 'AbortError') return null; /* altrimenti si scarica */ }
  }
  scarica(blob, nome); return nome;
}

// Nome libero nella cartella: non si sovrascrive mai un file esistente.
export async function nomeLibero(cartella, nome) {
  const punto = nome.lastIndexOf('.'), base = nome.slice(0, punto), est = nome.slice(punto);
  for (let i = 1; i < 1000; i++) {
    const prova = i === 1 ? nome : `${base}-${i}${est}`;
    try { await cartella.getFileHandle(prova); } catch { return prova; }
  }
  return `${base}-${Date.now()}${est}`;
}

// Salva più file in una cartella scelta dall'utente; ripiega su scaricamenti successivi.
export async function salvaMolti(file, cartella) {
  const scritti = [];
  if (!cartella && 'showDirectoryPicker' in window) {
    try { cartella = await window.showDirectoryPicker({ id: 'velum-esporta', mode: 'readwrite' }); }
    catch (e) { if (e.name === 'AbortError') return null; cartella = null; }
  }
  for (const f of file) {
    if (cartella) {
      const nome = await nomeLibero(cartella, f.nome);
      const h = await cartella.getFileHandle(nome, { create: true }), s = await h.createWritable();
      await s.write(f.blob); await s.close(); scritti.push(nome);
    } else { scarica(f.blob, f.nome); scritti.push(f.nome); await new Promise(r => setTimeout(r, 400)); }
  }
  return scritti;
}
