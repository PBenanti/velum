// Scorciatoie da tastiera configurabili. Modulo puro, verificato da tests/tasti.test.mjs.
// Ogni azione ha un tasto predefinito; l'utente può cambiarlo. Alcuni tasti restano fissi (frecce, cifre, Invio, Esc…).

export const AZIONI = [
  { id: 'adatta', nome: 'Adatta alla finestra', tasto: 'f', gruppo: 'Visore' },
  { id: 'cento', nome: 'Zoom al 100%', tasto: 'z', gruppo: 'Visore' },
  { id: 'pannello', nome: 'Apri e chiudi il pannello', tasto: 'g', gruppo: 'Visore' },
  { id: 'diagnostica', nome: 'Diagnostica: memoria e tasselli', tasto: 'd', gruppo: 'Visore' },
  { id: 'griglia', nome: 'Griglia delle miniature', tasto: 'm', gruppo: 'Catalogo' },
  { id: 'striscia', nome: 'Striscia delle foto in basso', tasto: 't', gruppo: 'Catalogo' },
  { id: 'scelta', nome: 'Bandiera: scelta', tasto: 's', gruppo: 'Catalogo' },
  { id: 'scartata', nome: 'Bandiera: scartata', tasto: 'r', gruppo: 'Catalogo' },
  { id: 'senza-bandiera', nome: 'Bandiera: nessuna', tasto: 'u', gruppo: 'Catalogo' },
  { id: 'guida', nome: 'Guida successiva (con Maiusc: orienta la guida)', tasto: 'o', gruppo: 'Guide' },
  { id: 'nascondi', nome: 'Nascondi e mostra le guide', tasto: 'h', gruppo: 'Guide' },
  { id: 'passo-indietro', nome: 'Costruzione della guida: passo indietro', tasto: ',', gruppo: 'Guide' },
  { id: 'passo-avanti', nome: 'Costruzione della guida: passo avanti', tasto: '.', gruppo: 'Guide' },
  { id: 'analisi', nome: 'Vista di analisi successiva (con Maiusc: precedente)', tasto: 'i', gruppo: 'Guide' },
  { id: 'ritaglio', nome: 'Ritaglia e ruota', tasto: 'c', gruppo: 'Modifica' },
  { id: 'scambia', nome: 'Scambia verticale e orizzontale', tasto: 'x', gruppo: 'Modifica' },
  { id: 'raddrizza', nome: 'Raddrizza tracciando una linea', tasto: 'l', gruppo: 'Modifica' },
  { id: 'ruota-sx', nome: 'Ruota di 90° a sinistra', tasto: '[', gruppo: 'Modifica' },
  { id: 'ruota-dx', nome: 'Ruota di 90° a destra', tasto: ']', gruppo: 'Modifica' },
  { id: 'confronto', nome: 'Confronta le varianti affiancate', tasto: 'v', gruppo: 'Modifica' },
  { id: 'proiezione', nome: 'Apri la proiezione per l\'aula', tasto: 'p', gruppo: 'Aula' },
  { id: 'blocca', nome: 'Blocca e sblocca la proiezione', tasto: 'b', gruppo: 'Aula' },
  { id: 'nero', nome: 'Schermo nero in proiezione', tasto: 'n', gruppo: 'Aula' },
  { id: 'penna', nome: 'Penna per le annotazioni', tasto: 'a', gruppo: 'Aula' },
];
export const FISSI = [
  ['Ctrl+O', 'Apri una cartella'], ['← →', 'Foto precedente e successiva'], ['Home, Fine', 'Prima e ultima foto'],
  ['0–5', 'Voto in stelle'], ['6–9', 'Etichetta rossa, gialla, verde, blu'], ['+ e −', 'Ingrandisci e riduci'],
  ['Rotella', 'Zoom sul punto del cursore'], ['Trascina', 'Sposta l\'immagine'], ['Doppio clic', 'Alterna tra adattata e 100%'],
  ['Invio, Esc', 'Chiudi ritaglio, confronto e griglia'], ['Ctrl+Z, Ctrl+Maiusc+Z', 'Annulla e ripeti'], ['F1', 'Manuale'], ['?', 'Informazioni e scorciatoie'],
];
const RISERVATI = new Set(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '+', '-', '=', '_', '?', ' ']);

// Un tasto come lo si confronta: un solo carattere, minuscolo. Tutto il resto (frecce, F1, Invio…) non è assegnabile.
export function normale(key) {
  if (typeof key !== 'string' || [...key].length !== 1) return null;
  const k = key.toLowerCase();
  return RISERVATI.has(k) ? null : k;
}
export function etichetta(tasto) { return tasto ? (tasto.length === 1 ? tasto.toUpperCase() : tasto) : '—'; }

// Scarta ciò che non è più valido (azioni sparite, tasti riservati, doppioni).
export function pulisci(personali) {
  const out = {}, usati = new Set();
  if (!personali || typeof personali !== 'object') return out;
  for (const a of AZIONI) {
    const t = personali[a.id];
    if (t === '') { out[a.id] = ''; continue; }
    const k = normale(t);
    if (k && !usati.has(k)) { out[a.id] = k; usati.add(k); }
  }
  return out;
}
export function tastoDi(personali, id) {
  const a = AZIONI.find(x => x.id === id); if (!a) return '';
  return personali && id in personali ? personali[id] : a.tasto;
}
// tasto -> azione. Un tasto personale vince su un predefinito che gli somiglia: l'azione che lo aveva resta senza tasto.
export function mappa(personali) {
  const p = pulisci(personali), m = new Map();
  for (const a of AZIONI) if (a.id in p && p[a.id]) m.set(p[a.id], a.id);
  for (const a of AZIONI) if (!(a.id in p) && !m.has(a.tasto)) m.set(a.tasto, a.id);
  return m;
}
// Assegna un tasto a un'azione. Restituisce { personali } oppure { errore }.
export function assegna(personali, id, key) {
  const k = normale(key);
  if (!AZIONI.some(a => a.id === id)) return { errore: 'Azione sconosciuta.' };
  if (!k) return { errore: 'Questo tasto è riservato: cifre, più, meno, punto interrogativo, frecce e tasti funzione non si possono assegnare.' };
  const p = pulisci(personali), altra = mappa(p).get(k);
  if (altra && altra !== id) return { errore: `Già usato da «${AZIONI.find(a => a.id === altra).nome}». Cambia prima quello.` };
  const a = AZIONI.find(x => x.id === id);
  if (k === a.tasto) delete p[id]; else p[id] = k;
  return { personali: p };
}
