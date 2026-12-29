// Catalogo: voti, bandiere, etichette colore, parole chiave, filtri, ordinamento e lezioni.
// Le funzioni di filtro e riconciliazione sono pure e verificate da tests/catalogo.test.mjs.
import { icona } from './icone.js';
import { rigaScatto } from './exif.js';
import { unisci } from './xmp.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const COLORI = { rosso: '#e5484d', giallo: '#f5c518', verde: '#46a758', blu: '#3e8ed0', viola: '#8e6ad8' };
export const filtriPredefiniti = () => ({ voto: 0, bandiera: 'tutte', colore: '', parola: '', testo: '', modificate: false, orientamento: '', cartella: '', sotto: true });
export const metaVuota = () => ({ voto: 0, bandiera: 0, colore: '', parole: [] });
const vuota = m => !m.voto && !m.bandiera && !m.colore && !(m.parole && m.parole.length) && !m.ricetta;

export function filtriAttivi(f) { const d = filtriPredefiniti(); return Object.keys(d).some(k => f[k] !== d[k]); }

// Cartella di una foto, dal suo percorso relativo: '' per quelle che stanno nella cartella aperta.
export const cartellaDi = percorso => { const i = percorso.lastIndexOf('/'); return i < 0 ? '' : percorso.slice(0, i); };
// Albero delle cartelle, in ordine: ogni nodo ha percorso, nome, livello, foto proprie e foto in tutto (sottocartelle comprese).
export function alberoCartelle(voci) {
  const nodi = new Map([['', { percorso: '', nome: '', livello: 0, proprie: 0, totale: 0 }]]);
  for (const v of voci) {
    const d = cartellaDi(v.percorso), parti = d ? d.split('/') : [];
    nodi.get('').totale++;
    for (let i = 1; i <= parti.length; i++) {
      const p = parti.slice(0, i).join('/');
      if (!nodi.has(p)) nodi.set(p, { percorso: p, nome: parti[i - 1], livello: i, proprie: 0, totale: 0 });
      nodi.get(p).totale++;
    }
    nodi.get(d).proprie++;
  }
  const ordine = new Intl.Collator('it', { numeric: true, sensitivity: 'base' }).compare;
  return [...nodi.values()].sort((a, b) => {
    const pa = a.percorso ? a.percorso.split('/') : [], pb = b.percorso ? b.percorso.split('/') : [];
    for (let i = 0; i < Math.min(pa.length, pb.length); i++) { const c = ordine(pa[i], pb[i]); if (c) return c; }
    return pa.length - pb.length;
  });
}

// voci: tutte le foto; foto: metadati per percorso; cache: dati di scatto e proporzioni per percorso.
export function filtra(voci, foto, cache, f, ordine = 'nome') {
  const testo = (f.testo || '').trim().toLowerCase();
  const out = voci.filter(v => {
    const m = foto[v.percorso] || {}, c = cache[v.percorso] || {};
    if (f.sotto === false) { if (cartellaDi(v.percorso) !== (f.cartella || '')) return false; }
    else if (f.cartella) { const d = cartellaDi(v.percorso); if (d !== f.cartella && !d.startsWith(f.cartella + '/')) return false; }
    if ((m.voto || 0) < (f.voto || 0)) return false;
    if (f.bandiera === 'scelte' && m.bandiera !== 1) return false;
    if (f.bandiera === 'non-scartate' && m.bandiera === -1) return false;
    if (f.bandiera === 'scartate' && m.bandiera !== -1) return false;
    if (f.colore && m.colore !== f.colore) return false;
    if (f.parola && !(m.parole || []).includes(f.parola)) return false;
    if (testo && !v.percorso.toLowerCase().includes(testo)) return false;
    if (f.modificate && !m.ricetta) return false;
    if (f.orientamento) {
      if (!c.rapporto) return false;
      const o = c.rapporto > 1.03 ? 'orizzontale' : c.rapporto < 0.97 ? 'verticale' : 'quadrato';
      if (o !== f.orientamento) return false;
    }
    return true;
  });
  if (ordine === 'voto') out.sort((a, b) => ((foto[b.percorso] || {}).voto || 0) - ((foto[a.percorso] || {}).voto || 0));
  else if (ordine === 'data') {
    const d = v => ((cache[v.percorso] || {}).exif || {}).data || '';
    out.sort((a, b) => (d(a) && d(b) ? d(a).localeCompare(d(b)) : d(a) ? -1 : d(b) ? 1 : 0));
  }
  return out;
}

// Dopo una nuova lettura della cartella: i metadati di un file sparito passano al file nuovo
// che ha la stessa impronta (dimensione e data), cioè a una foto spostata o rinominata.
export function riconcilia(foto, percorsiPresenti, impronteNuove) {
  const presenti = new Set(percorsiPresenti), spostate = [];
  const orfani = Object.entries(foto).filter(([p, m]) => !presenti.has(p) && m.impronta);
  for (const [nuovo, firma] of Object.entries(impronteNuove)) {
    if (foto[nuovo]) continue;
    const i = orfani.findIndex(([, m]) => m.impronta === firma);
    if (i < 0) continue;
    const [vecchio, m] = orfani.splice(i, 1)[0];
    foto[nuovo] = m; delete foto[vecchio]; spostate.push([vecchio, nuovo]);
  }
  return spostate;
}

export class Catalogo {
  constructor({ pannello, pannelloSx, archivio, avviso, alFiltro, alMeta, corrente, voci, riscansiona, vaiA, ricarica, esportaPdf }) {
    this.pannelloSx = pannelloSx || null;       // colonna sinistra: filtri e archivio; a destra restano foto scelta e lezioni
    this.esportaPdf = esportaPdf || (() => {}); this.pdf = { guide: true, note: false, nomi: true, dati: true };
    this.ricarica = ricarica || (() => {});
    Object.assign(this, { pannello, archivio });
    this.avviso = avviso || (() => {}); this.alFiltro = alFiltro || (() => {}); this.alMeta = alMeta || (() => {});
    this.corrente = corrente || (() => null); this.voci = voci || (() => []); this.riscansiona = riscansiona || (() => {}); this.vaiA = vaiA || (() => {});
    this.radice = null; this.foto = {}; this.lezioni = []; this.cache = {};
    this.filtri = filtriPredefiniti(); this.ordine = 'nome'; this.lezione = -1; this.inLezione = false;
    this._timer = 0; this.dove = ''; this.indice = null;      // indice: lettura in corso dei dati delle foto { fatti, totale }
    this._eventi(); this.costruisci();
  }

  // ---------- Dati ----------
  async apri(radice) {
    this.radice = radice || null;
    this.foto = {}; this.lezioni = []; this.cache = {}; this.filtri = filtriPredefiniti(); this.ordine = 'nome'; this.lezione = -1; this.inLezione = false;
    const { daFile, locale } = await this.archivio.leggiCatalogo(this.radice);
    const dati = daFile || (locale && locale.dati) || null;       // il file nella cartella fa testo
    if (dati && dati.foto && typeof dati.foto === 'object') this.foto = dati.foto;
    if (dati && Array.isArray(dati.lezioni)) this.lezioni = dati.lezioni.filter(l => l && Array.isArray(l.voci)).map(l => ({ nome: String(l.nome || 'Lezione').slice(0, 60), voci: l.voci.filter(v => v && typeof v.percorso === 'string') }));
    if (locale && locale.cache && typeof locale.cache === 'object') this.cache = locale.cache;
    this.ricostruito = !!daFile && !(locale && locale.dati);
    if (this.lezioni.length) this.lezione = 0;
    this.costruisci();
  }
  meta(voce) { return voce ? { ...metaVuota(), ...(this.foto[voce.percorso] || {}) } : metaVuota(); }
  info(voce) { return (voce && this.cache[voce.percorso]) || {}; }
  rigaScatto(voce) { return rigaScatto(this.info(voce).exif); }

  imposta(voce, campo, valore, muto) {
    if (!voce) return;
    const m = this.foto[voce.percorso] || (this.foto[voce.percorso] = {});
    if (m[campo] === valore) return;
    m[campo] = valore;
    const c = this.cache[voce.percorso]; if (c && c.impronta) m.impronta = c.impronta;
    if (vuota({ ...metaVuota(), ...m })) delete this.foto[voce.percorso];
    this._salva();
    if (!muto) { this.costruisci(); this.alMeta(voce); }
  }
  // Dati scoperti generando la miniatura: dati di scatto, proporzioni, impronta del file.
  ricorda(voce, info) {
    const prima = this.cache[voce.percorso] || {};
    const c = this.cache[voce.percorso] = { exif: info.exif || prima.exif || null, rapporto: info.rapporto || prima.rapporto || 0, impronta: info.impronta || prima.impronta || '' };
    if (info.impronta || prima.letto) c.letto = 1;      // misure, dati di scatto e voti XMP sono già stati cercati
    if (info.origine || prima.origine) c.origine = info.origine || prima.origine;
    if (prima.xmpVisto) c.xmpVisto = prima.xmpVisto;
    // Voti, etichette e parole dati in altri programmi: si prendono una volta sola, e solo dove Velum non ha già un valore.
    if (info.xmp && c.xmpVisto !== c.impronta) {
      c.xmpVisto = c.impronta;
      const meta = { ...metaVuota(), ...(this.foto[voce.percorso] || {}) }, presi = unisci(meta, info.xmp);
      if (presi.length) { this.foto[voce.percorso] = meta; this.importati = (this.importati || 0) + 1; this.alMeta(voce); }
    }
    const m = this.foto[voce.percorso]; if (m && c.impronta) m.impronta = c.impronta;
    this._salva(4000);
    if (voce === this.corrente()) this.costruisci();
  }
  _salva(ms = 600) {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.salvaOra(), ms);
  }
  async salvaOra() {
    clearTimeout(this._timer);
    const dati = { velum: 1, aggiornato: new Date().toISOString(), foto: this.foto, lezioni: this.lezioni };
    this.dove = await this.archivio.salvaCatalogo(this.radice, dati, this.cache);
  }

  paroleUsate() { const s = new Set(); for (const m of Object.values(this.foto)) for (const p of m.parole || []) s.add(p); return [...s].sort((a, b) => a.localeCompare(b, 'it')); }

  // Elenco da mostrare: la lezione in corso, oppure le foto che passano i filtri.
  elenco(tutte) {
    if (this.inLezione && this.lezioni[this.lezione]) {
      const per = new Map(tutte.map(v => [v.percorso, v]));
      return this.lezioni[this.lezione].voci.map(x => per.get(x.percorso)).filter(Boolean);
    }
    return filtra(tutte, this.foto, this.cache, this.filtri, this.ordine);
  }
  varianteDiLezione(voce) {
    if (!this.inLezione || !this.lezioni[this.lezione] || !voce) return null;
    const x = this.lezioni[this.lezione].voci.find(v => v.percorso === voce.percorso);
    return x && Number.isInteger(x.variante) ? x.variante : null;
  }
  async riconcilia(tutte) {
    // Per riconoscere una foto spostata serve l'impronta dei file nuovi: la si legge solo se c'è qualcosa da ritrovare.
    const presenti = new Set(tutte.map(v => v.percorso));
    if (Object.entries(this.foto).some(([p, m]) => !presenti.has(p) && m.impronta)) {
      for (const v of tutte) {
        if (this.foto[v.percorso] || (this.cache[v.percorso] && this.cache[v.percorso].impronta)) continue;
        try { const f = await v.file(); (this.cache[v.percorso] || (this.cache[v.percorso] = {})).impronta = `${f.size}-${f.lastModified}`; } catch { /* file illeggibile */ }
      }
    }
    const firme = {};
    for (const v of tutte) { const c = this.cache[v.percorso]; if (c && c.impronta) firme[v.percorso] = c.impronta; }
    const spostate = riconcilia(this.foto, tutte.map(v => v.percorso), firme);
    for (const [vecchio, nuovo] of spostate) for (const l of this.lezioni) for (const x of l.voci) if (x.percorso === vecchio) x.percorso = nuovo;
    if (spostate.length) this._salva();
    return spostate;
  }

  // ---------- Pannello ----------
  costruisci() {
    const attivo = document.activeElement;
    if (attivo && this._zone().some(z => z.contains(attivo)) && /^(INPUT|TEXTAREA)$/.test(attivo.tagName) && attivo.type !== 'checkbox') return;   // non si interrompe chi scrive
    const voce = this.corrente(), m = this.meta(voce), dis = voce ? '' : ' disabled', inf = this.info(voce), e = inf.exif || {};
    const tutte = this.voci(), mostrate = this.elenco(tutte).length, f = this.filtri;
    const opz = (valori, corrente) => Object.entries(valori).map(([k, t]) => `<option value="${esc(k)}"${String(k) === String(corrente) ? ' selected' : ''}>${esc(t)}</option>`).join('');
    const parole = this.paroleUsate(), lez = this.lezioni[this.lezione];
    const dato = (nome, valore) => (valore ? `<tr><th>${nome}</th><td>${esc(valore)}</td></tr>` : '');
    const scatto = rigaScatto(e);
    let h = `<h2>Foto scelta</h2>
      <div class="campo"><span>Voto</span><div class="stelle" role="group" aria-label="Voto">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="stella${n <= m.voto ? ' piena' : ''}" data-voto="${n}" aria-label="${n} ${n === 1 ? 'stella' : 'stelle'}" aria-pressed="${n === m.voto}"${dis}>${icona(n <= m.voto ? 'stella-piena' : 'stella', 20)}</button>`).join('')}</div></div>
      <div class="campo colonna"><span>Bandiera</span><div class="bottoni terna">${[[1, 'Scelta', 'bandiera-piena'], [0, 'Nessuna', 'bandiera'], [-1, 'Scartata', 'bandiera-no']].map(([v, t, ic]) => `<button type="button" data-bandiera="${v}" aria-pressed="${m.bandiera === v}"${dis}>${icona(ic, 16)}${t}</button>`).join('')}</div></div>
      <div class="campo"><span>Etichetta</span><div class="tavolozza">${Object.entries(COLORI).map(([k, c]) => `<button type="button" class="campione${m.colore === k ? ' sel' : ''}" data-etichetta="${k}" style="background:${c}" aria-label="Etichetta ${k}" aria-pressed="${m.colore === k}"${dis}></button>`).join('')}<button type="button" class="piccolo" data-etichetta=""${dis}${m.colore ? '' : ' hidden'}>Togli</button></div></div>
      <label class="campo colonna"><span>Parole chiave, separate da virgole</span><input type="text" data-c="parole" list="elenco-parole" value="${esc((m.parole || []).join(', '))}" placeholder="paesaggio, controluce"${dis}></label>
      <datalist id="elenco-parole">${parole.map(p => `<option value="${esc(p)}">`).join('')}</datalist>`;
    if (voce) h += `<table class="dati-scatto">${dato('File', voce.percorso)}${dato('Coppia', voce.raw ? 'RAW e JPEG (' + voce.raw + ')' : '')}${dato(inf.origine && inf.origine.tipo === 'dng' ? 'Sensore' : 'Misure', e.larghezza ? `${e.larghezza} × ${e.altezza} px` : '')}${dato('Anteprima', inf.origine && inf.origine.anteprima ? `${inf.origine.anteprima.w} × ${inf.origine.anteprima.h} px${inf.origine.ridotta ? ' (ridotta)' : ''}` : '')}${dato('Scatto', scatto)}${dato('Fotocamera', e.fotocamera)}${dato('Obiettivo', e.obiettivo)}${dato('Data', e.data ? new Date(e.data).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }) : '')}</table>`;
    h += `<h2>Filtri</h2>
      <p class="conteggio${filtriAttivi(f) || this.inLezione ? ' attivo' : ''}" role="status">${this.inLezione && lez ? `Lezione «${esc(lez.nome)}»: ${mostrate} foto` : `${mostrate} di ${tutte.length} foto`}</p>
      <label class="campo"><span>Voto minimo</span><select data-f="voto">${opz({ 0: 'Qualsiasi', 1: '★ o più', 2: '★★ o più', 3: '★★★ o più', 4: '★★★★ o più', 5: '★★★★★' }, f.voto)}</select></label>
      <label class="campo"><span>Bandiera</span><select data-f="bandiera">${opz({ tutte: 'Tutte', scelte: 'Solo scelte', 'non-scartate': 'Non scartate', scartate: 'Solo scartate' }, f.bandiera)}</select></label>
      <label class="campo"><span>Etichetta</span><select data-f="colore">${opz({ '': 'Qualsiasi', ...Object.fromEntries(Object.keys(COLORI).map(k => [k, k[0].toUpperCase() + k.slice(1)])) }, f.colore)}</select></label>
      <label class="campo"><span>Parola</span><select data-f="parola">${opz({ '': 'Qualsiasi', ...Object.fromEntries(parole.map(p => [p, p])) }, f.parola)}</select></label>
      ${this.indice ? `<p class="tenue indice-foto" role="status">Leggo i dati delle foto: ${this.indice.fatti} di ${this.indice.totale}. Fino alla fine, i filtri per formato e per voto dato in altri programmi sono parziali.</p>` : ''}
      <label class="campo"><span>Formato</span><select data-f="orientamento">${opz({ '': 'Qualsiasi', orizzontale: 'Orizzontale', verticale: 'Verticale', quadrato: 'Quadrato' }, f.orientamento)}</select></label>
      <label class="campo"><span>Nome</span><input type="text" data-f="testo" value="${esc(f.testo)}" placeholder="contiene…"></label>
      <label class="campo spunta"><input type="checkbox" data-f="modificate" ${f.modificate ? 'checked' : ''}><span>Solo foto modificate</span></label>
      <label class="campo"><span>Ordine</span><select data-c="ordine">${opz({ nome: 'Per nome', data: 'Per data di scatto', voto: 'Per voto' }, this.ordine)}</select></label>
      <div class="bottoni terna"><button type="button" data-a="azzera"${filtriAttivi(f) ? '' : ' disabled'}>Azzera filtri</button><button type="button" data-a="riscansiona" aria-label="Rileggi cartella"${this.radice ? '' : ' disabled'} title="Rilegge la cartella: file aggiunti, tolti, spostati">${icona('rileggi', 16)}Rileggi</button></div>
      <h2>Lezioni</h2>
      <div class="campo"><span>Lezione</span><select data-c="lezione"${this.lezioni.length ? '' : ' disabled'}>${this.lezioni.length ? this.lezioni.map((l, i) => `<option value="${i}"${i === this.lezione ? ' selected' : ''}>${esc(l.nome)} (${l.voci.length})</option>`).join('') : '<option>Nessuna lezione</option>'}</select></div>
      ${lez ? `<label class="campo"><span>Nome</span><input type="text" data-c="nome-lezione" maxlength="60" value="${esc(lez.nome)}"></label>` : ''}
      <div class="bottoni coppia"><button type="button" data-a="nuova-lezione">${icona('piu', 16)}Nuova</button><button type="button" data-a="aggiungi"${lez && voce ? '' : ' disabled'} title="Aggiunge la foto che stai guardando, con la variante attiva">${icona('lezione-aggiungi', 16)}Aggiungi questa foto</button></div>
      ${lez ? `<ol class="voci-lezione">${lez.voci.map((x, i) => `<li><button type="button" class="collegamento" data-vai="${i}" title="${esc(x.percorso)}">${esc(x.percorso.split('/').pop())}</button><span class="bottoni"><button type="button" class="icona piccolo" data-su="${i}" aria-label="Sposta su"${i ? '' : ' disabled'}>↑</button><button type="button" class="icona piccolo" data-giu="${i}" aria-label="Sposta giù"${i < lez.voci.length - 1 ? '' : ' disabled'}>↓</button><button type="button" class="icona piccolo" data-togli="${i}" aria-label="Togli dalla lezione" title="Togli dalla lezione">${icona('togli', 14)}</button></span></li>`).join('')}</ol>
      <div class="bottoni"><button type="button" data-a="avvia" class="${this.inLezione ? '' : 'primario'}" aria-pressed="${this.inLezione}"${lez.voci.length ? '' : ' disabled'}>${icona(this.inLezione ? 'esci' : 'avvia')}${this.inLezione ? 'Esci dalla lezione' : 'Avvia la lezione'}</button><button type="button" data-a="elimina-lezione">${icona('cestino', 16)}Elimina</button></div>
      <div class="pdf-lezione"><p class="titolo-costruzione">Dispensa in PDF</p>
        <div class="spunte">${[['guide', 'Guide'], ['note', 'Note del docente'], ['nomi', 'Nomi dei file'], ['dati', 'Dati di scatto']].map(([k, t]) => `<label><input type="checkbox" data-pdf="${k}" ${this.pdf[k] ? 'checked' : ''}>${t}</label>`).join('')}</div>
        <div class="bottoni"><button type="button" data-a="pdf-lezione"${lez.voci.length ? '' : ' disabled'} title="Una pagina per foto, con la variante scelta per la lezione">${icona('pdf')}Esporta la lezione in PDF…</button></div></div>` : '<p class="tenue">Una lezione è una sequenza ordinata di foto, ciascuna con la sua variante e le sue guide.</p>'}
      <h2>Archivio</h2>${this._archivio()}`;
    // Albero delle cartelle: compare solo se la cartella aperta ha sottocartelle con foto.
    const albero = this.inLezione ? [] : alberoCartelle(tutte);
    let hc = '';
    if (albero.length > 1) {
      hc = `<h2>Cartelle</h2><div class="albero" role="group" aria-label="Cartelle">${albero.map(n => {
        const scelta = (f.cartella || '') === n.percorso && (n.percorso !== '' || f.sotto === false || true);
        const conta = f.sotto === false ? n.proprie : n.totale;
        return `<button type="button" class="nodo${scelta ? ' sel' : ''}" data-cartella="${esc(n.percorso)}" aria-current="${scelta}" style="padding-left:${6 + n.livello * 14}px" title="${esc(n.percorso || (this.radice ? this.radice.name : 'Tutte le foto'))}"><span class="nome-nodo">${esc(n.percorso ? n.nome : (this.radice ? this.radice.name : 'Tutte le foto'))}</span><span class="conta numeri">${conta}</span></button>`;
      }).join('')}</div>
      <label class="campo spunta"><input type="checkbox" data-f="sotto" ${f.sotto !== false ? 'checked' : ''}><span>Comprese le sottocartelle</span></label>`;
    }
    // I titoli delle zone prendono la loro icona solo alla fine, perché sopra servono come punti di taglio.
    const vesti = t => t.replace('<h2>Filtri</h2>', `<h2 class="con-icona">${icona('imbuto', 16)}Filtri</h2>`).replace('<h2>Lezioni</h2>', `<h2 class="con-icona">${icona('lezione', 16)}Lezioni</h2>`).replace('<h2>Cartelle</h2>', `<h2 class="con-icona">${icona('cartella', 16)}Cartelle</h2>`).replace('<h2>Archivio</h2>', `<h2 class="con-icona">${icona('dati', 16)}Archivio</h2>`);
    if (!this.pannelloSx) { this.pannello.innerHTML = vesti(hc + h); return; }
    // Filtri e archivio vanno nella colonna sinistra; foto scelta e lezioni nel pannello destro.
    const iF = h.indexOf('<h2>Filtri</h2>'), iL = h.indexOf('<h2>Lezioni</h2>'), iA = h.indexOf('<h2>Archivio</h2>');
    this.pannello.innerHTML = vesti(h.slice(0, iF) + h.slice(iL, iA));
    const sx = this.pannelloSx, albEl = sx.querySelector('.albero'), scorri = albEl ? albEl.scrollTop : 0;
    sx.innerHTML = vesti(hc + h.slice(iF, iL) + h.slice(iA));
    if (scorri) { const a = sx.querySelector('.albero'); if (a) a.scrollTop = scorri; }
  }
  _zone() { return [this.pannello, this.pannelloSx].filter(Boolean); }

  // Dove finiscono catalogo, ricette e annotazioni: accanto alle foto o in una cartella a parte.
  _archivio() {
    const A = this.archivio, st = A.statoDati ? A.statoDati() : { modo: 'accanto' };
    if (!A.cartelleDisponibili) return '<p class="tenue">Questo browser non può scrivere nelle cartelle: voti e modifiche restano nel browser. Con Chrome o Edge si possono salvare su disco.</p>';
    let h = '';
    if (st.modo === 'cartella') h += `<p class="dove-dati"><b>Cartella dei dati:</b> «${esc(st.nome)}»${this.radice ? `, sottocartella «${esc(this.radice.name)}»` : ''}.</p><p class="tenue">Catalogo, modifiche e annotazioni si salvano lì, non accanto alle foto.</p>`;
    else if (st.modo === 'irraggiungibile') h += `<p class="dove-dati avviso-dati"><b>Cartella dei dati «${esc(st.nome)}» non raggiungibile.</b></p><p class="tenue">Finché non la ricolleghi, salvo accanto alle foto. Quando torna, vale per ogni foto la versione più recente.</p>`;
    else h += `<p class="dove-dati"><b>Accanto alle foto.</b></p><p class="tenue">${this.radice ? (this.dove === 'browser' ? 'La cartella non è aperta in scrittura: per ora tutto resta nel browser.' : `Il catalogo è il file «${A.FILE_CATALOGO}» nella cartella delle foto; ogni foto modificata ha accanto il suo file «.compo.json».`) : 'Apri una cartella per conservare voti, lezioni e modifiche.'}</p>`;
    h += '<div class="bottoni colonna-bottoni">';
    if (st.modo === 'irraggiungibile') h += '<button type="button" class="primario" data-a="ricollega-dati">Ricollega la cartella</button>';
    h += `<button type="button" data-a="scegli-dati">${icona('dati', 16)}${st.modo === 'accanto' ? 'Scegli una cartella per i dati…' : 'Cambia cartella…'}</button>`;
    if (st.modo === 'cartella') h += `<button type="button" data-a="copia-dati"${this.radice ? '' : ' disabled'} title="Copia nella cartella dei dati le modifiche che stanno accanto alle foto di questa cartella">Porta qui le modifiche esistenti</button>`;
    if (st.modo !== 'accanto') h += '<button type="button" data-a="accanto-foto">Torna a salvare accanto alle foto</button>';
    h += '</div><p class="tenue">Per OneDrive o Google Drive scegli la cartella sincronizzata sul computer: la copia nel cloud la fa il loro programma.</p>';
    return h;
  }
  async _cambiaArchivio(azione, cartellaScelta) {
    const A = this.archivio;
    try {
      if (azione === 'scegli-dati') { await this.salvaOra(); if (cartellaScelta) await A.impostaCartellaDati(cartellaScelta); else await A.scegliCartellaDati(); }
      else if (azione === 'ricollega-dati') { const st = await A.preparaCartellaDati(true); if (st.modo !== 'cartella') { this.avviso('La cartella non risponde: controlla che il disco o la sincronizzazione siano attivi, oppure sceglila di nuovo.', 6000); this.costruisci(); return; } }
      else if (azione === 'accanto-foto') { await this.salvaOra(); await A.togliCartellaDati(); }
      else if (azione === 'copia-dati') {
        await this.salvaOra();
        const n = await A.copiaNeiDati(this.radice, this.voci());
        this.avviso(n ? `${n} ${n === 1 ? 'modifica copiata' : 'modifiche copiate'} nella cartella dei dati. I file accanto alle foto restano dove sono.` : 'Niente da copiare: la cartella dei dati è già aggiornata.', 5000);
        return;
      }
    } catch (e) { if (!e || e.name !== 'AbortError') this.avviso('Non sono riuscito a usare quella cartella.', 5000); return; }
    // Dal posto nuovo si rilegge; se lì non c'è ancora nulla, ci si scrive subito ciò che si ha.
    const foto = this.foto, lezioni = this.lezioni;
    await this.ricarica();
    if (this.radice && !Object.keys(this.foto).length && !this.lezioni.length && (Object.keys(foto).length || lezioni.length)) { this.foto = foto; this.lezioni = lezioni; this.lezione = lezioni.length ? 0 : -1; }
    await this.salvaOra(); this.costruisci();
    const st = A.statoDati();
    this.avviso(st.modo === 'cartella' ? `Da ora salvo nella cartella «${st.nome}».` : 'Da ora salvo accanto alle foto.', 4000);
  }

  _filtro(campo, valore) { this.filtri[campo] = valore; this.costruisci(); this.alFiltro(); }
  _lezioniCambiate(filtro) { this._salva(); this.costruisci(); if (filtro || this.inLezione) this.alFiltro(); }

  _eventi() { for (const z of this._zone()) this._eventiDi(z); }
  _eventiDi(p) {
    p.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const voce = this.corrente(), d = b.dataset, lez = this.lezioni[this.lezione];
      if (['scegli-dati', 'ricollega-dati', 'accanto-foto', 'copia-dati'].includes(d.a)) { this._cambiaArchivio(d.a); return; }
      if (d.a === 'pdf-lezione' && lez) { this.esportaPdf(lez, { ...this.pdf }); return; }
      if (d.cartella !== undefined) { this._filtro('cartella', d.cartella); return; }
      if (d.voto) { const n = +d.voto; this.imposta(voce, 'voto', this.meta(voce).voto === n ? 0 : n); }
      else if (d.bandiera !== undefined) this.imposta(voce, 'bandiera', +d.bandiera);
      else if (d.etichetta !== undefined) this.imposta(voce, 'colore', this.meta(voce).colore === d.etichetta ? '' : d.etichetta);
      else if (d.a === 'azzera') { this.filtri = filtriPredefiniti(); this.costruisci(); this.alFiltro(); }
      else if (d.a === 'riscansiona') this.riscansiona();
      else if (d.a === 'nuova-lezione') { this.lezioni.push({ nome: `Lezione ${this.lezioni.length + 1}`, voci: [] }); this.lezione = this.lezioni.length - 1; this._lezioniCambiate(); }
      else if (d.a === 'aggiungi' && lez && voce) {
        if (lez.voci.some(x => x.percorso === voce.percorso)) { this.avviso('Questa foto è già nella lezione.'); return; }
        lez.voci.push({ percorso: voce.percorso, variante: this.varianteAttiva ? this.varianteAttiva() : 0 }); this._lezioniCambiate();
      }
      else if (d.a === 'avvia' && lez) { this.inLezione = !this.inLezione; this.costruisci(); this.alFiltro(true); }
      else if (d.a === 'elimina-lezione' && lez) {
        if (!d.conferma) { b.dataset.conferma = '1'; b.textContent = 'Confermi?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.conferma; b.innerHTML = icona('cestino', 16) + 'Elimina'; } }, 3000); return; }
        const era = this.inLezione; this.lezioni.splice(this.lezione, 1); this.lezione = Math.min(this.lezione, this.lezioni.length - 1); this.inLezione = false; this._lezioniCambiate(era);
      }
      else if (d.vai !== undefined && lez) this.vaiA(lez.voci[+d.vai].percorso);
      else if (d.su !== undefined && lez) { const i = +d.su; [lez.voci[i - 1], lez.voci[i]] = [lez.voci[i], lez.voci[i - 1]]; this._lezioniCambiate(); }
      else if (d.giu !== undefined && lez) { const i = +d.giu; [lez.voci[i + 1], lez.voci[i]] = [lez.voci[i], lez.voci[i + 1]]; this._lezioniCambiate(); }
      else if (d.togli !== undefined && lez) { lez.voci.splice(+d.togli, 1); this._lezioniCambiate(); }
    });
    p.addEventListener('change', e => {
      const el = e.target, voce = this.corrente();
      if (el.dataset.pdf) { this.pdf[el.dataset.pdf] = el.checked; return; }
      if (el.dataset.f) this._filtro(el.dataset.f, el.type === 'checkbox' ? el.checked : el.dataset.f === 'voto' ? +el.value : el.value);
      else if (el.dataset.c === 'ordine') { this.ordine = el.value; this.alFiltro(); }
      else if (el.dataset.c === 'lezione') { this.lezione = +el.value; this.costruisci(); if (this.inLezione) this.alFiltro(true); }
      else if (el.dataset.c === 'nome-lezione' && this.lezioni[this.lezione]) { this.lezioni[this.lezione].nome = el.value.trim().slice(0, 60) || 'Lezione'; el.blur(); this._lezioniCambiate(); }
      else if (el.dataset.c === 'parole' && voce) {
        const parole = [...new Set(el.value.split(',').map(s => s.trim().toLowerCase().slice(0, 40)).filter(Boolean))].slice(0, 30);
        el.blur(); this.imposta(voce, 'parole', parole);
      }
    });
    // Il filtro sul nome agisce mentre si scrive, senza ricostruire il pannello.
    p.addEventListener('input', e => { if (e.target.dataset.f === 'testo') { this.filtri.testo = e.target.value; this.alFiltro(); const c = this._zone().map(z => z.querySelector('.conteggio')).find(Boolean); if (c) c.textContent = `${this.elenco(this.voci()).length} di ${this.voci().length} foto`; } });
  }
}
