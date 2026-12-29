// Guide importate: disegni dell'utente (PNG con trasparenza, SVG, WebP) da sovrapporre alle foto.
// Stanno nel browser (IndexedDB), ridotti a 1600 px sul lato lungo; la finestra di proiezione legge lo stesso archivio.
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
  await salva();
}
