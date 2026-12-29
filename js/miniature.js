// Miniature: generate una volta, conservate nel file system privato del browser (OPFS) e riusate.
// Chi chiede una miniatura la riceve appena pronta; le richieste più recenti passano avanti,
// così le foto visibili arrivano prima di quelle fuori schermo.
import { leggiExif } from './exif.js';
import { apriDng, apriHeic, eDng, eHeic } from './decode.js';
import { analizzaDng } from './dng.js';
import { leggiXmp, estraiXmp } from './xmp.js';

const ALTEZZA = 240, IN_PARALLELO = 2, MASSIMO_IN_MEMORIA = 900;

function impronta(testo) {       // FNV-1a a 64 bit, in esadecimale: basta per dare un nome ai file
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < testo.length; i++) { h ^= BigInt(testo.charCodeAt(i)); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; }
  return h.toString(16).padStart(16, '0');
}

export class Miniature {
  constructor({ alInfo } = {}) {
    this.alInfo = alInfo || (() => {});        // (voce, { exif, rapporto, impronta }) quando si scoprono i dati della foto
    this.radice = '';
    this.url = new Map();                      // percorso -> URL dell'immagine pronta
    this.attese = new Map();                   // percorso -> promessa in corso
    this.coda = []; this.attive = 0; this.generate = 0; this.daCache = 0;
    this._dir = null;
  }
  async _cartella() {
    if (this._dir === null) {
      try { this._dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('velum-miniature', { create: true }); }
      catch { this._dir = false; }             // senza OPFS le miniature restano solo in memoria
    }
    return this._dir || null;
  }
  cambiaRadice(nome) {
    for (const u of this.url.values()) URL.revokeObjectURL(u);
    this.url.clear(); this.attese.clear(); this.coda = []; this.radice = nome || '';
  }
  pronta(voce) { return this.url.get(voce.percorso) || null; }

  // Restituisce una promessa con l'URL della miniatura (o null se la foto non si può leggere).
  chiedi(voce) {
    const pronta = this.url.get(voce.percorso);
    if (pronta) return Promise.resolve(pronta);
    let p = this.attese.get(voce.percorso);
    if (p) {       // richiesta di nuovo: passa in testa alla coda
      const i = this.coda.findIndex(c => c.voce === voce); if (i > 0) this.coda.unshift(this.coda.splice(i, 1)[0]);
      return p;
    }
    p = new Promise(risolvi => { this.coda.unshift({ voce, risolvi }); });
    this.attese.set(voce.percorso, p);
    this._avanti();
    return p;
  }
  _avanti() {
    while (this.attive < IN_PARALLELO && this.coda.length) {
      const { voce, risolvi } = this.coda.shift(), radice = this.radice;
      this.attive++;
      this._prepara(voce).catch(() => null).then(u => {
        this.attive--;
        if (radice === this.radice) { this.attese.delete(voce.percorso); if (u) this._ricorda(voce.percorso, u); } else if (u) URL.revokeObjectURL(u);
        risolvi(radice === this.radice ? u : null);
        this._avanti();
      });
    }
  }
  _ricorda(percorso, u) {
    this.url.set(percorso, u);
    if (this.url.size > MASSIMO_IN_MEMORIA) { const [k, v] = this.url.entries().next().value; URL.revokeObjectURL(v); this.url.delete(k); }
  }

  // Metadati XMP: prima il file accanto alla foto (foto.xmp o foto.dng.xmp), poi quelli dentro la foto.
  async _xmp(voce, testa, incorporato) {
    try { if (voce.xmp) { const x = leggiXmp(await (await voce.xmp.getFile()).text()); if (x) return x; } } catch { /* file illeggibile */ }
    try { return leggiXmp(incorporato || (testa ? estraiXmp(testa) : null)); } catch { return null; }
  }

  async _prepara(voce) {
    const file = await voce.file(), firma = `${file.size}-${file.lastModified}`;
    const nome = impronta(`${this.radice}/${voce.percorso}|${firma}`) + '.jpg', dir = await this._cartella();
    const dng = eDng(file.name), heic = eHeic(file.name);
    // I dati di scatto stanno nella prima parte del file (nei DNG, negli indici).
    let exif = null, testa = null, incorporato = null, origine = null;
    if (!dng) { try { testa = await file.slice(0, 262144).arrayBuffer(); exif = leggiExif(testa); } catch { /* si prosegue senza */ } }
    let salvata = null;
    if (dir) { try { const f = await (await dir.getFileHandle(nome)).getFile(); if (f.size > 0) salvata = f; } catch { /* non ancora generata */ } }
    if (salvata) {
      this.daCache++;
      if (dng) { try { const a = await analizzaDng((da, quanti) => file.slice(da, da + quanti).arrayBuffer(), file.size); exif = { ...a.exif }; delete exif.orientamento; incorporato = a.xmp; } catch { /* resta senza dati */ } }
      const xmp = await this._xmp(voce, testa, incorporato);
      if (exif && exif.larghezza) this.alInfo(voce, { exif, rapporto: exif.larghezza / exif.altezza, impronta: firma, xmp });
      else { const b = await createImageBitmap(salvata); this.alInfo(voce, { exif, rapporto: b.width / b.height, impronta: firma, xmp }); b.close(); }
      return URL.createObjectURL(salvata);
    }
    let bmp;
    if (dng) { const r = await apriDng(file, ALTEZZA); bmp = r.bitmap; exif = r.exif; incorporato = r.xmp; origine = r.origine; }
    else if (heic) { try { bmp = await createImageBitmap(file, { resizeHeight: ALTEZZA, resizeQuality: 'medium' }); } catch { bmp = await apriHeic(file); } origine = { tipo: 'heic' }; }
    else bmp = await createImageBitmap(file, { resizeHeight: ALTEZZA, resizeQuality: 'medium' });
    const scala = Math.min(1, ALTEZZA / bmp.height), tela = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * scala)), Math.max(1, Math.round(bmp.height * scala)));
    const c = tela.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(bmp, 0, 0, tela.width, tela.height);
    const rapporto = bmp.width / bmp.height; bmp.close();
    const blob = await tela.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
    this.generate++;
    const info = { exif, rapporto, impronta: firma, xmp: await this._xmp(voce, testa, incorporato) };
    if (origine) info.origine = origine;
    this.alInfo(voce, info);
    if (dir) {
      try { const w = await (await dir.getFileHandle(nome, { create: true })).createWritable(); await w.write(blob); await w.close(); } catch { /* resta in memoria */ }
    }
    return URL.createObjectURL(blob);
  }
}
