// Accesso ai file: cartelle con la File System Access API (Chrome ed Edge),
// con ripiego su trascinamento e selezione di file singoli.
import { eImmagine } from './decode.js';

export const cartelleDisponibili = 'showDirectoryPicker' in window;
const confronta = new Intl.Collator('it', { numeric: true, sensitivity: 'base' }).compare;

// Piccolo archivio chiave-valore in IndexedDB per ricordare la cartella tra le sessioni.
function archivio() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('velum', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}
async function leggi(chiave) {
  const db = await archivio();
  return new Promise((ok, ko) => {
    const r = db.transaction('kv').objectStore('kv').get(chiave);
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  });
}
async function scrivi(chiave, valore) {
  const db = await archivio();
  return new Promise((ok, ko) => {
    const t = db.transaction('kv', 'readwrite');
    t.objectStore('kv').put(valore, chiave);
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
