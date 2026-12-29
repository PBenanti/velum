// Guide importate: disegni dell'utente (PNG con trasparenza, SVG, WebP) da sovrapporre alle foto.
// Stanno nel browser (IndexedDB), ridotti a 1600 px sul lato lungo; la finestra di proiezione legge lo stesso archivio.
// Se c'è una cartella dei dati, una copia sta anche lì (sottocartella «velum-guide»), così i disegni seguono catalogo e ricette su un altro computer.
const LATO = 1600, MASSIMO = 24;
const cache = new Map();        // id -> { id, nome, w, h, dati, url, bitmap }
let caricate = null;

function db() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('velum', 3);
    r.onupgradeneeded = () => { for (const n of ['kv', 'ricette', 'cataloghi']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); };
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  });
}
async function leggi() { const d = await db(); return new Promise((ok, ko) => { const r = d.transaction('kv').objectStore('kv').get('guideImportate'); r.onsuccess = () => ok(Array.isArray(r.result) ? r.result : []); r.onerror = () => ko(r.error); }); }
async function scrivi(lista) { const d = await db(); return new Promise((ok, ko) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(lista, 'guideImportate'); t.oncomplete = () => ok(); t.onerror = () => ko(t.error); }); }

async function prepara(v) {
  const blob = await (await fetch(v.dati)).blob();
  return { ...v, url: URL.createObjectURL(blob), bitmap: await createImageBitmap(blob) };
}
// Legge l'archivio (una volta; «di nuovo» lo rilegge, per la finestra di proiezione).
export function carica(diNuovo = false) {
  if (caricate && !diNuovo) return caricate;
  caricate = (async () => {
    let lista = []; try { lista = await leggi(); } catch { /* archivio non disponibile */ }
    for (const v of lista) { if (cache.has(v.id)) continue; try { cache.set(v.id, await prepara(v)); } catch { /* immagine illeggibile */ } }
    for (const id of [...cache.keys()]) if (!lista.some(v => v.id === id)) { const c = cache.get(id); URL.revokeObjectURL(c.url); c.bitmap.close(); cache.delete(id); }
    return elenco();
  })();
  return caricate;
}
export const elenco = () => [...cache.values()].map(v => ({ id: v.id, nome: v.nome, w: v.w, h: v.h }));
export const trova = id => cache.get(id) || null;

async function salva() { await scrivi([...cache.values()].map(v => ({ id: v.id, nome: v.nome, w: v.w, h: v.h, dati: v.dati }))); }

// Aggiunge un file: lo ridisegna su una tela (così anche un SVG diventa un'immagine a misura fissa) e lo conserva come PNG.
export async function aggiungi(file) {
  await carica();
  if (cache.size >= MASSIMO) throw new Error(`Si possono tenere al massimo ${MASSIMO} guide importate: togline una.`);
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.decoding = 'async'; img.src = url; await img.decode();
    let w = img.naturalWidth || 0, h = img.naturalHeight || 0;
    if (!(w > 0 && h > 0)) { w = 1600; h = 1067; }
    const f = img.naturalWidth > 0 ? Math.min(1, LATO / Math.max(w, h)) : LATO / Math.max(w, h), W = Math.max(1, Math.round(w * f)), H = Math.max(1, Math.round(h * f));
    const tela = document.createElement('canvas'); tela.width = W; tela.height = H;
    tela.getContext('2d').drawImage(img, 0, 0, W, H);
    const v = { id: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nome: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Guida', w: W, h: H, dati: tela.toDataURL('image/png') };
    cache.set(v.id, await prepara(v));
    await salva();
    return { id: v.id, nome: v.nome, w: W, h: H };
  } catch (e) { if (e && /massimo/.test(e.message)) throw e; throw new Error('Non riesco a leggere questo file come immagine.'); }
  finally { URL.revokeObjectURL(url); }
}
export async function togli(id) {
  const c = cache.get(id); if (!c) return;
  URL.revokeObjectURL(c.url); c.bitmap.close(); cache.delete(id);
  eliminati.add(id);
  await salva();
}

// ---------- Copia nella cartella dei dati ----------
const eliminati = new Set();      // disegni tolti in questa sessione: vanno tolti anche dalla cartella
export const FILE_INDICE = 'indice.json';
const inDataUrl = blob => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ko(r.error); r.readAsDataURL(blob); });
// Allinea il browser e la cartella: ciò che manca da una parte si copia dall'altra; ciò che è stato tolto si toglie ovunque.
// Restituisce quanti disegni sono arrivati dalla cartella e quanti ci sono stati scritti.
export async function sincronizza(dir) {
  await carica();
  let indice = { velum: 1, guide: [], eliminati: [] };
  try { const o = JSON.parse(await (await (await dir.getFileHandle(FILE_INDICE)).getFile()).text()); if (o && Array.isArray(o.guide)) indice = { velum: 1, guide: o.guide.filter(v => v && typeof v.id === 'string' && /^[a-z0-9]+$/i.test(v.id)), eliminati: Array.isArray(o.eliminati) ? o.eliminati.filter(x => typeof x === 'string') : [] }; } catch { /* cartella nuova */ }
  let arrivati = 0, scritti = 0, cambiato = false, locale = false;
  // Tolti qui: spariscono dalla cartella. Tolti altrove: spariscono da qui.
  for (const id of eliminati) { if (!indice.eliminati.includes(id)) { indice.eliminati.push(id); cambiato = true; } }
  for (const id of indice.eliminati) {
    if (indice.guide.some(v => v.id === id)) { indice.guide = indice.guide.filter(v => v.id !== id); cambiato = true; try { await dir.removeEntry(id + '.png'); } catch { /* già tolto */ } }
    const c = cache.get(id); if (c) { URL.revokeObjectURL(c.url); c.bitmap.close(); cache.delete(id); locale = true; }
  }
  indice.eliminati = indice.eliminati.slice(-200);
  for (const v of indice.guide) {
    if (cache.has(v.id) || cache.size >= MASSIMO) continue;
    try {
      const dati = await inDataUrl(await (await dir.getFileHandle(v.id + '.png')).getFile());
      cache.set(v.id, await prepara({ id: v.id, nome: String(v.nome || 'Guida').slice(0, 60), w: +v.w || 0, h: +v.h || 0, dati })); arrivati++; locale = true;
    } catch { /* file mancante o illeggibile */ }
  }
  for (const c of cache.values()) {
    if (indice.guide.some(v => v.id === c.id)) continue;
    try {
      const w = await (await dir.getFileHandle(c.id + '.png', { create: true })).createWritable(); await w.write(await (await fetch(c.dati)).blob()); await w.close();
      indice.guide.push({ id: c.id, nome: c.nome, w: c.w, h: c.h }); scritti++; cambiato = true;
    } catch { /* cartella in sola lettura */ }
  }
  if (cambiato) { try { const w = await (await dir.getFileHandle(FILE_INDICE, { create: true })).createWritable(); await w.write(JSON.stringify(indice, null, 1)); await w.close(); } catch { /* si riprova alla prossima */ } }
  if (locale) await salva();
  return { arrivati, scritti, tolti: locale && !arrivati };
}
