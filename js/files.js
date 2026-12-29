// Accesso ai file: cartelle con la File System Access API (Chrome ed Edge),
// con ripiego su trascinamento e selezione di file singoli.
import { eImmagine } from './decode.js';

export const cartelleDisponibili = 'showDirectoryPicker' in window;
const confronta = new Intl.Collator('it', { numeric: true, sensitivity: 'base' }).compare;

// Piccolo archivio chiave-valore in IndexedDB per ricordare la cartella tra le sessioni.
function archivio() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('velum', 3);
    r.onupgradeneeded = () => {
      for (const nome of ['kv', 'ricette', 'cataloghi']) if (!r.result.objectStoreNames.contains(nome)) r.result.createObjectStore(nome);
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}
async function leggi(chiave, deposito = 'kv') {
  const db = await archivio();
  return new Promise((ok, ko) => {
    const r = db.transaction(deposito).objectStore(deposito).get(chiave);
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  });
}
async function scrivi(chiave, valore, deposito = 'kv') {
  const db = await archivio();
  return new Promise((ok, ko) => {
    const t = db.transaction(deposito, 'readwrite');
    t.objectStore(deposito).put(valore, chiave);
    t.oncomplete = () => ok(); t.onerror = () => ko(t.error);
  });
}

// Una voce dell'elenco: { nome, file(): Promise<File>, handle? }
// percorso: relativo alla cartella aperta; cartella: quella che contiene il file (per la ricetta accanto alla foto).
const RE_RAW = /\.(nef|nrw|cr2|cr3|crw|arw|srf|sr2|raf|orf|rw2|pef|dng|3fr|iiq|x3f)$/i;
const senzaEstensione = n => n.replace(/\.[^.]+$/, '').toLowerCase();
async function elencoDaCartella(radice, massimaProfondita = 6) {
  const voci = [];
  async function visita(cartella, prefisso, profondita) {
    const qui = [], raw = new Map(), sotto = [], xmp = new Map();
    for await (const h of cartella.values()) {
      if (h.kind === 'file') {
        if (/\.xmp$/i.test(h.name)) xmp.set(h.name.toLowerCase(), h);
        else if (eImmagine(h.name)) qui.push(h);
        else if (RE_RAW.test(h.name)) raw.set(senzaEstensione(h.name), h.name);
      } else if (h.kind === 'directory' && profondita < massimaProfondita && !/^[._]/.test(h.name)) sotto.push(h);
    }
    // Un DNG con accanto il JPEG dello stesso scatto: si lavora sul JPEG, il DNG è il suo gemello.
    const sviluppati = new Set(qui.filter(h => !RE_RAW.test(h.name)).map(h => senzaEstensione(h.name)));
    for (const h of qui.filter(h => RE_RAW.test(h.name) && sviluppati.has(senzaEstensione(h.name)))) raw.set(senzaEstensione(h.name), h.name);
    for (const h of qui) {
      if (RE_RAW.test(h.name) && sviluppati.has(senzaEstensione(h.name))) continue;
      const voce = { nome: h.name, percorso: prefisso + h.name, cartella, handle: h, file: () => h.getFile() };
      const gemello = raw.get(senzaEstensione(h.name));      // coppia RAW e JPEG: una sola foto
      if (gemello) voce.raw = gemello;
      const accanto = xmp.get(h.name.toLowerCase() + '.xmp') || xmp.get(senzaEstensione(h.name) + '.xmp');
      if (accanto) voce.xmp = accanto;
      voci.push(voce);
    }
    sotto.sort((a, b) => confronta(a.name, b.name));
    for (const d of sotto) await visita(d, prefisso + d.name + '/', profondita + 1);
  }
  await visita(radice, '', 0);
  voci.sort((a, b) => confronta(a.percorso, b.percorso));
  return voci;
}

export async function apriCartella() {
  // Lettura e scrittura: dalla tappa 2a le modifiche si salvano accanto alle foto.
  const cartella = await window.showDirectoryPicker({ id: 'velum', mode: 'readwrite' });
  await scrivi('cartella', cartella).catch(() => {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  return { nome: cartella.name, cartella, voci: await elencoDaCartella(cartella) };
}

export async function cartellaRicordata() {
  if (!cartelleDisponibili) return null;
  try { return (await leggi('cartella')) || null; } catch { return null; }
}

// Va chiamata da un gesto dell'utente: il browser può chiedere di nuovo il permesso.
export async function riapriCartella(cartella) {
  const opz = { mode: 'readwrite' };
  let stato = await cartella.queryPermission(opz);
  if (stato !== 'granted') stato = await cartella.requestPermission(opz);
  if (stato !== 'granted') return null;
  return { nome: cartella.name, cartella, voci: await elencoDaCartella(cartella) };
}

export function daFile(lista) {
  const voci = [...lista].filter(f => eImmagine(f.name)).map(f => ({ nome: f.name, percorso: f.name, file: async () => f }));
  voci.sort((a, b) => confronta(a.nome, b.nome));
  return { nome: null, cartella: null, voci };
}

// Trascinamento: una cartella (se il browser lo consente) oppure file sciolti.
export async function daTrascinamento(dataTransfer) {
  const elementi = [...(dataTransfer.items || [])].filter(i => i.kind === 'file');
  if (elementi.length && 'getAsFileSystemHandle' in DataTransferItem.prototype) {
    const handle = await Promise.all(elementi.map(i => i.getAsFileSystemHandle().catch(() => null)));
    const cartella = handle.find(h => h && h.kind === 'directory');
    if (cartella) {
      await scrivi('cartella', cartella).catch(() => {});
      return { nome: cartella.name, cartella, voci: await elencoDaCartella(cartella), solaLettura: true };
    }
    const voci = handle.filter(h => h && h.kind === 'file' && eImmagine(h.name))
      .map(h => ({ nome: h.name, percorso: h.name, handle: h, file: () => h.getFile() }));
    if (voci.length) { voci.sort((a, b) => confronta(a.nome, b.nome)); return { nome: null, cartella: null, voci }; }
  }
  return daFile(dataTransfer.files || []);
}

// ---------- Ricette ----------
// La ricetta di una foto sta in «nome.estensione.compo.json» accanto alla foto, se la cartella
// è aperta in scrittura; una copia resta sempre nel browser. L'originale non viene mai riscritto.
export const SUFFISSO_RICETTA = '.compo.json';
const chiaveRicetta = (cartella, nome) => (cartella ? cartella.name : '') + '/' + nome;

export async function daCartella(cartella) {
  return { nome: cartella.name, cartella, voci: await elencoDaCartella(cartella) };
}

async function scrivibile(cartella) {
  try { return !!cartella && (!cartella.queryPermission || (await cartella.queryPermission({ mode: 'readwrite' })) === 'granted'); }
  catch { return false; }
}

// ---------- Cartella dei dati ----------
// Di norma ricette e catalogo stanno accanto alle foto. Si può scegliere invece una cartella a parte
// (per esempio dentro OneDrive o Google Drive sincronizzati sul computer): lì ogni cartella di foto
// ha una sottocartella con il suo nome, che contiene il catalogo e le ricette con gli stessi percorsi delle foto.
let dati = null, datiNome = '', datiStato = 'accanto';        // 'accanto' | 'cartella' | 'irraggiungibile'
const librerie = new WeakMap();

export function statoDati() { return { modo: datiStato, nome: datiNome }; }
export async function impostaCartellaDati(handle) {
  dati = handle; datiNome = handle.name; datiStato = 'cartella';
  await scrivi('cartellaDati', handle).catch(() => {});
  return statoDati();
}
export async function scegliCartellaDati() {
  return impostaCartellaDati(await window.showDirectoryPicker({ id: 'velum-dati', mode: 'readwrite' }));
}
export async function togliCartellaDati() {
  dati = null; datiNome = ''; datiStato = 'accanto';
  await scrivi('cartellaDati', null).catch(() => {});
  return statoDati();
}
// Da chiamare all'avvio e a ogni apertura di cartella. «chiedi» va usato solo dopo un gesto dell'utente:
// il browser può voler riconfermare il permesso sulla cartella a ogni sessione.
export async function preparaCartellaDati(chiedi = false) {
  if (datiStato === 'cartella' && dati) return statoDati();
  let h = dati;
  if (!h) { try { h = await leggi('cartellaDati'); } catch { h = null; } }
  if (!h) { datiStato = 'accanto'; datiNome = ''; return statoDati(); }
  datiNome = h.name; datiStato = 'irraggiungibile';
  try {
    let p = h.queryPermission ? await h.queryPermission({ mode: 'readwrite' }) : 'granted';
    if (p !== 'granted' && chiedi && h.requestPermission) p = await h.requestPermission({ mode: 'readwrite' });
    if (p === 'granted') { for await (const _ of h.keys()) break; dati = h; datiStato = 'cartella'; }      // la lettura di prova scopre un disco scollegato
  } catch { /* resta irraggiungibile */ }
  return statoDati();
}
// Che cosa c'è in una cartella candidata a ospitare i dati: cataloghi già presenti, guide importate, e se ci si può scrivere.
export async function esaminaCartellaDati(h) {
  const esito = { nome: h.name, librerie: [], guide: 0, altro: 0, scrivibile: false };
  try {
    for await (const [nome, voce] of h.entries()) {
      if (voce.kind !== 'directory') { if (!nome.startsWith('.')) esito.altro++; continue; }
      if (nome === 'velum-guide') { try { const o = JSON.parse(await (await (await voce.getFileHandle('indice.json')).getFile()).text()); esito.guide = Array.isArray(o.guide) ? o.guide.length : 0; } catch { /* vuota */ } continue; }
      try { await voce.getFileHandle(FILE_CATALOGO); esito.librerie.push(nome); } catch { esito.altro++; }
    }
  } catch { return esito; }
  try { const p = await h.getFileHandle('velum-prova.tmp', { create: true }); const w = await p.createWritable(); await w.write('ok'); await w.close(); await h.removeEntry('velum-prova.tmp'); esito.scrivibile = true; } catch { /* sola lettura */ }
  esito.librerie.sort((a, b) => confronta(a, b));
  return esito;
}
// Sottocartella dei dati con i disegni delle guide importate.
export async function cartellaGuide(crea = true) {
  if (datiStato !== 'cartella' || !dati) return null;
  try { return await dati.getDirectoryHandle('velum-guide', { create: crea }); } catch { return null; }
}
async function libreria(radice, crea) {
  if (datiStato !== 'cartella' || !dati || !radice) return null;
  let p = librerie.get(radice);
  if (!p || p.dati !== dati) {
    try { p = { dati, dir: await dati.getDirectoryHandle(radice.name, { create: crea }) }; librerie.set(radice, p); } catch { return null; }
  }
  return p.dir;
}
async function fileNeiDati(radice, percorso, crea) {
  let dir = await libreria(radice, crea); if (!dir) return null;
  const parti = percorso.split('/'), nome = parti.pop();
  try {
    for (const parte of parti) dir = await dir.getDirectoryHandle(parte, { create: crea });
    return await dir.getFileHandle(nome, { create: crea });
  } catch { return null; }
}
async function leggiJson(h) {
  try { const o = JSON.parse(await (await h.getFile()).text()); return o && typeof o === 'object' ? o : null; } catch { return null; }
}
async function scriviJson(h, oggetto, rientro) {
  const w = await h.createWritable(); await w.write(JSON.stringify(oggetto, null, rientro)); await w.close();
}
const quando = o => (o ? Date.parse(o.modificata || o.aggiornato || '') || 0 : -1);
const piuRecente = (a, b) => (quando(b) > quando(a) ? b : a);       // a parità vince il primo

// «dove» è facoltativo: { radice, percorso } dice a quale cartella di foto appartiene il file e con che percorso.
export async function leggiRicetta(cartella, nome, dove) {
  let neiDati = null, accanto = null;
  if (dove && dove.radice) { const h = await fileNeiDati(dove.radice, dove.percorso + SUFFISSO_RICETTA, false); if (h) neiDati = await leggiJson(h); }
  if (cartella) { try { accanto = await leggiJson(await cartella.getFileHandle(nome + SUFFISSO_RICETTA)); } catch { /* nessun file accanto alla foto */ } }
  const trovata = piuRecente(neiDati, accanto);
  if (trovata) return trovata;
  try { return (await leggi(chiaveRicetta(cartella, nome), 'ricette')) || null; } catch { return null; }
}

// Restituisce 'dati' (cartella dei dati), 'file' (accanto alla foto) oppure 'browser'.
export async function salvaRicetta(cartella, nome, ricetta, dove) {
  await scrivi(chiaveRicetta(cartella, nome), ricetta, 'ricette').catch(() => {});
  if (dove && dove.radice && datiStato === 'cartella') {
    const h = await fileNeiDati(dove.radice, dove.percorso + SUFFISSO_RICETTA, true);
    if (h) { try { await scriviJson(h, ricetta, 2); return 'dati'; } catch { /* si prova accanto alla foto */ } }
  }
  if (await scrivibile(cartella)) {
    try { await scriviJson(await cartella.getFileHandle(nome + SUFFISSO_RICETTA, { create: true }), ricetta, 2); return 'file'; }
    catch { /* si resta sulla copia nel browser */ }
  }
  return 'browser';
}

// ---------- Catalogo ----------
// Voti, etichette, parole chiave e lezioni stanno in «velum-catalogo.json», nella cartella dei dati se scelta,
// altrimenti nella cartella delle foto. Una copia resta nel browser.
export const FILE_CATALOGO = 'velum-catalogo.json';

export async function leggiCatalogo(radice) {
  let neiDati = null, accanto = null, locale = null;
  if (radice) {
    const h = await fileNeiDati(radice, FILE_CATALOGO, false); if (h) neiDati = await leggiJson(h);
    try { accanto = await leggiJson(await radice.getFileHandle(FILE_CATALOGO)); } catch { /* non c'è ancora */ }
  }
  try { locale = (await leggi(radice ? radice.name : '', 'cataloghi')) || null; } catch { /* facoltativo */ }
  return { daFile: piuRecente(neiDati, accanto), locale: locale && typeof locale === 'object' ? locale : null };
}

// dati: ciò che l'utente ha scelto (va anche su file); cache: dati di scatto e proporzioni (solo nel browser).
export async function salvaCatalogo(radice, contenuto, cache) {
  await scrivi(radice ? radice.name : '', { dati: contenuto, cache }, 'cataloghi').catch(() => {});
  if (radice && datiStato === 'cartella') {
    const h = await fileNeiDati(radice, FILE_CATALOGO, true);
    if (h) { try { await scriviJson(h, contenuto, 1); return 'dati'; } catch { /* si prova nella cartella delle foto */ } }
  }
  if (await scrivibile(radice)) {
    try { await scriviJson(await radice.getFileHandle(FILE_CATALOGO, { create: true }), contenuto, 1); return 'file'; }
    catch { /* si resta sulla copia nel browser */ }
  }
  return 'browser';
}

// Copia nella cartella dei dati le ricette che stanno accanto alle foto (senza toglierle da lì e senza
// sostituire quelle più recenti già presenti). Restituisce quante ne ha copiate.
export async function copiaNeiDati(radice, voci) {
  if (datiStato !== 'cartella' || !radice) return 0;
  let copiate = 0;
  for (const v of voci) {
    let accanto = null;
    try { accanto = await leggiJson(await (v.cartella || radice).getFileHandle(v.nome + SUFFISSO_RICETTA)); } catch { continue; }
    if (!accanto) continue;
    const esistente = await fileNeiDati(radice, v.percorso + SUFFISSO_RICETTA, false);
    if (esistente && quando(await leggiJson(esistente)) >= quando(accanto)) continue;
    const h = await fileNeiDati(radice, v.percorso + SUFFISSO_RICETTA, true);
    if (h) { try { await scriviJson(h, accanto, 2); copiate++; } catch { /* si prosegue con le altre */ } }
  }
  return copiate;
}
