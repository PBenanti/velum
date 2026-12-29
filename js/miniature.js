// Miniature: generate una volta, conservate nel file system privato del browser (OPFS) e riusate.
// Chi chiede una miniatura la riceve appena pronta; le richieste più recenti passano avanti,
// così le foto visibili arrivano prima di quelle fuori schermo.
import { leggiExif } from './exif.js';
import { apriDng, apriHeic, eDng, eHeic } from './decode.js';
import { analizzaDng } from './dng.js';
import { leggiXmp, estraiXmp } from './xmp.js';
import { disegnaVariante, dimensioniVariante } from './resa.js';
import * as G from './geometria.js';

const ALTEZZA = 240, IN_PARALLELO = 2, MASSIMO_IN_MEMORIA = 900;
const ALTEZZA_SORGENTE = 720;     // la miniatura di una foto modificata si ricava da una copia più grande, perché il ritaglio ne tiene solo una parte

function impronta(testo) {       // FNV-1a a 64 bit, in esadecimale: basta per dare un nome ai file
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < testo.length; i++) { h ^= BigInt(testo.charCodeAt(i)); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; }
  return h.toString(16).padStart(16, '0');
}

export class Miniature {
  constructor({ alInfo, haRicetta, ricetta, alCambio } = {}) {
    this.haRicetta = haRicetta || (() => false);   // la foto ha modifiche salvate?
    this.ricetta = ricetta || (async () => null);  // legge la ricetta di una foto
    this.alCambio = alCambio || (() => {});        // una miniatura già mostrata è stata rifatta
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

  // Rifà la miniatura di una foto dopo che le sue modifiche sono cambiate. La vecchia resta al suo posto finché arriva la nuova.
  async rifai(voce) {
    const radice = this.radice;
    const u = await this._prepara(voce).catch(() => null);
    if (radice !== this.radice || !u) { if (u) URL.revokeObjectURL(u); return; }
    const prima = this.url.get(voce.percorso);
    this.url.delete(voce.percorso); this._ricorda(voce.percorso, u);
    if (prima && prima !== u) setTimeout(() => URL.revokeObjectURL(prima), 4000);
    this.alCambio(voce);
  }

  // Miniatura fedele: la variante in uso, con ritaglio, rotazione, prospettiva, luce e colore. Null se la foto è intatta.
  async _fedele(voce, file, firma, dir) {
    const r = await this.ricetta(voce);
    if (!r || !Array.isArray(r.varianti) || !r.varianti.length) return null;
    const v = r.varianti[Number.isInteger(r.attiva) ? r.attiva : 0] || r.varianti[0];
    if (!v || G.eIdentita(G.deserializza(v, 300, 200))) return null;
    const chiave = JSON.stringify([v.orientamento, v.specchio, v.angolo, v.ritaglio, v.formato, v.verticale, v.prospettiva, v.regolazioni]);
    const nome = impronta(`${this.radice}/${voce.percorso}|${firma}|${chiave}`) + '-m.jpg';
    if (dir) { try { const f = await (await dir.getFileHandle(nome)).getFile(); if (f.size > 0) { this.daCache++; return URL.createObjectURL(f); } } catch { /* da generare */ } }
    let bmp;
    if (eDng(file.name)) bmp = (await apriDng(file, ALTEZZA_SORGENTE)).bitmap;
    else if (eHeic(file.name)) { try { bmp = await createImageBitmap(file, { resizeHeight: ALTEZZA_SORGENTE, resizeQuality: 'medium' }); } catch { bmp = await apriHeic(file); } }
    else bmp = await createImageBitmap(file, { resizeHeight: ALTEZZA_SORGENTE, resizeQuality: 'medium' });
    try {
      const d = dimensioniVariante(v, bmp.width, bmp.height), scala = Math.min(1, ALTEZZA / d.h, 480 / d.w);
      const larg = Math.max(1, Math.round(d.w * scala)), alt = Math.max(1, Math.round(d.h * scala));
      const tela = new OffscreenCanvas(larg, alt), c = tela.getContext('2d');
      c.fillStyle = '#000'; c.fillRect(0, 0, larg, alt);
      disegnaVariante(c, bmp, v, bmp.width, bmp.height, larg, alt);
      const blob = await tela.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
      this.fedeli = (this.fedeli || 0) + 1;
      if (dir) { try { const w = await (await dir.getFileHandle(nome, { create: true })).createWritable(); await w.write(blob); await w.close(); } catch { /* resta in memoria */ } }
      return URL.createObjectURL(blob);
    } finally { bmp.close(); }
  }

  // Lettura veloce dei soli dati (misure, dati di scatto, voti dati in altri programmi) senza generare le miniature:
  // serve perché filtri e ordinamenti valgano per tutta la cartella, non solo per le foto già viste.
  async indicizza(voci, alProgresso = () => {}) {
    const radice = this.radice; let prossima = 0, fatti = 0;
    const una = async voce => {
      const file = await voce.file(), firma = `${file.size}-${file.lastModified}`;
      let exif = null, testa = null, incorporato = null, rapporto = 0;
      if (eDng(file.name)) {
        const a = await analizzaDng((da, quanti) => file.slice(da, da + quanti).arrayBuffer(), file.size); exif = { ...a.exif }; incorporato = a.xmp;
        const m = a.sensore || a.anteprime[0]; if (m && m.w && m.h) rapporto = a.orientamento >= 5 && a.orientamento <= 8 ? m.h / m.w : m.w / m.h;
        delete exif.orientamento;
      } else {
        testa = await file.slice(0, 262144).arrayBuffer(); exif = leggiExif(testa);
        if (!(exif && exif.larghezza)) {      // PNG: le misure stanno nell'intestazione
          const d = new DataView(testa);
          if (d.byteLength > 24 && d.getUint32(0) === 0x89504e47 && d.getUint32(12) === 0x49484452) exif = { ...(exif || {}), larghezza: d.getUint32(16), altezza: d.getUint32(20) };
        }
      }
      if (!rapporto && exif && exif.larghezza && exif.altezza) rapporto = exif.larghezza / exif.altezza;
      if (!rapporto) { this.chiediDopo(voce); return; }      // formati senza misure in testa: ci pensa la miniatura
      const xmp = await this._xmp(voce, testa, incorporato);
      if (radice === this.radice) this.alInfo(voce, { exif, rapporto, impronta: firma, xmp });
    };
    const lavora = async () => {
      while (prossima < voci.length && radice === this.radice) {
        const voce = voci[prossima++];
        try { await una(voce); } catch { /* file illeggibile: resta senza dati */ }
        fatti++; alProgresso(fatti, voci.length);
        if (fatti % 40 === 0) await new Promise(r => setTimeout(r, 0));      // si lascia respirare l'interfaccia
      }
    };
    await Promise.all([lavora(), lavora(), lavora(), lavora()]);
    return radice === this.radice;
  }
  // Come chiedi, ma senza passare davanti alle richieste delle foto visibili.
  chiediDopo(voce) {
    if (this.url.has(voce.percorso) || this.attese.has(voce.percorso)) return;
    const p = new Promise(risolvi => { this.coda.push({ voce, risolvi }); });
    this.attese.set(voce.percorso, p); this._avanti();
  }

  async _prepara(voce) {
    const u = await this._base(voce);
    if (!u || !this.haRicetta(voce)) return u;
    try {
      const file = await voce.file(), f = await this._fedele(voce, file, `${file.size}-${file.lastModified}`, await this._cartella());
      if (f) { URL.revokeObjectURL(u); return f; }
    } catch { /* resta la miniatura dell'originale */ }
    return u;
  }
  async _base(voce) {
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
