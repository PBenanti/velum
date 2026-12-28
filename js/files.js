// Accesso ai file: cartelle con la File System Access API (Chrome ed Edge),
// con ripiego su trascinamento e selezione di file singoli.
import { eImmagine } from './decode.js';

export const cartelleDisponibili = 'showDirectoryPicker' in window;
const confronta = new Intl.Collator('it', { numeric: true, sensitivity: 'base' }).compare;

// Piccolo archivio chiave-valore in IndexedDB per ricordare la cartella tra le sessioni.
function archivio() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('velum', 2);
    r.onupgradeneeded = () => {
      for (const nome of ['kv', 'ricette']) if (!r.result.objectStoreNames.contains(nome)) r.result.createObjectStore(nome);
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
async function elencoDaCartella(cartella) {
  const voci = [];
  for await (const h of cartella.values()) {
    if (h.kind === 'file' && eImmagine(h.name)) voci.push({ nome: h.name, handle: h, file: () => h.getFile() });
  }
  voci.sort((a, b) => confronta(a.nome, b.nome));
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
  const voci = [...lista].filter(f => eImmagine(f.name)).map(f => ({ nome: f.name, file: async () => f }));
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
      .map(h => ({ nome: h.name, handle: h, file: () => h.getFile() }));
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

export async function leggiRicetta(cartella, nome) {
  if (cartella) {
    try {
      const h = await cartella.getFileHandle(nome + SUFFISSO_RICETTA);
      const r = JSON.parse(await (await h.getFile()).text());
      if (r && typeof r === 'object') return r;
    } catch { /* nessun file accanto alla foto, o file illeggibile: si prova il browser */ }
  }
  try { return (await leggi(chiaveRicetta(cartella, nome), 'ricette')) || null; } catch { return null; }
}

// Restituisce 'file' se la ricetta è stata scritta accanto alla foto, altrimenti 'browser'.
export async function salvaRicetta(cartella, nome, ricetta) {
  await scrivi(chiaveRicetta(cartella, nome), ricetta, 'ricette').catch(() => {});
  if (await scrivibile(cartella)) {
    try {
      const h = await cartella.getFileHandle(nome + SUFFISSO_RICETTA, { create: true });
      const w = await h.createWritable();
      await w.write(JSON.stringify(ricetta, null, 2));
      await w.close();
      return 'file';
    } catch { /* si resta sulla copia nel browser */ }
  }
  return 'browser';
}
