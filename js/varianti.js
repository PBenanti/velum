// Varianti: più ricette per la stessa foto, con nome, confrontabili affiancate ed esportabili.
import { icona } from './icone.js';
import { disegnaVariante, dimensioniVariante } from './resa.js';
import * as Esporta from './esporta.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const copia = o => JSON.parse(JSON.stringify(o));
const CHIAVE_ESPORTA = 'velum.esporta.v1';

export class Varianti {
  constructor({ editor, guide, visore, pannello, pannelloEsporta, confronto, alCambio, avviso, nomeSorgente }) {
    Object.assign(this, { editor, guide, visore, pannello, pannelloEsporta, confronto });
    this.alCambio = alCambio || (() => {}); this.avviso = avviso || (() => {}); this.nomeSorgente = nomeSorgente || (() => 'foto');
    this.lista = [{ nome: 'Principale' }]; this.attiva = 0; this.w = 0; this.h = 0;
    this.opz = { tipo: 'jpeg', qualita: 0.92, latoLungo: '', guide: false };
    try { Object.assign(this.opz, JSON.parse(localStorage.getItem(CHIAVE_ESPORTA) || '{}')); } catch { /* facoltativo */ }
    this._eventi();
    this._costruisci();
  }

  get pronta() { return this.editor.pronta; }

  // ---------- Stato ----------
  carica(ricetta, w, h) {
    this.w = w; this.h = h; this.chiudiConfronto();
    const v = ricetta && Array.isArray(ricetta.varianti) ? ricetta.varianti.filter(x => x && typeof x === 'object') : [];
    this.lista = v.length ? v.map((x, i) => ({ ...x, nome: typeof x.nome === 'string' && x.nome.trim() ? x.nome.trim().slice(0, 60) : `Variante ${i + 1}` })) : [{ nome: 'Principale' }];
    this.attiva = Math.min(Math.max(0, (ricetta && ricetta.attiva) | 0), this.lista.length - 1);
    // Compatibilità con le ricette della versione 0.3: guide comuni a tutta la foto.
    if (ricetta && Array.isArray(ricetta.guide)) for (const x of this.lista) if (!Array.isArray(x.guide)) x.guide = copia(ricetta.guide);
    this._mostra();
  }
  svuota() { this.lista = [{ nome: 'Principale' }]; this.attiva = 0; this.w = this.h = 0; this.chiudiConfronto(); this._costruisci(); }

  _mostra() {
    const v = this.lista[this.attiva];
    this.editor.attivo = false;
    this.editor.carica(v, this.w, this.h);
    if (Array.isArray(v.guide)) this.guide.imposta(v.guide);
    this._costruisci();
  }
  // Riporta nella variante attiva lo stato corrente dell'editor e delle guide.
  raccogli() {
    if (!this.pronta) return;
    const v = this.lista[this.attiva];
    Object.assign(v, this.editor.esporta());
    v.guide = copia(this.guide.elenco);
  }
  ricetta() {
    this.raccogli();
    return { velum: 1, sorgente: this.nomeSorgente(), dimensioni: [this.w, this.h], varianti: copia(this.lista), attiva: this.attiva, modificata: new Date().toISOString() };
  }

  seleziona(i) {
    if (!this.pronta || i === this.attiva || !this.lista[i]) return;
    this.raccogli(); this.attiva = i; this._mostra(); this.alCambio();
  }
  nuova() {
    if (!this.pronta) return;
    this.raccogli();
    const nomi = new Set(this.lista.map(v => v.nome));
    let n = this.lista.length + 1; while (nomi.has(`Variante ${n}`)) n++;
    this.lista.push({ ...copia(this.lista[this.attiva]), nome: `Variante ${n}` });
    this.attiva = this.lista.length - 1;
    this._mostra(); this.alCambio();
    this.avviso(`Creata «Variante ${n}», copia di quella che stavi guardando.`);
  }
  rinomina(nome) {
    nome = String(nome).trim().slice(0, 60); if (!nome || !this.pronta) return;
    this.lista[this.attiva].nome = nome; this._costruisci(); this.alCambio();
  }
  elimina() {
    if (!this.pronta || this.lista.length < 2) return;
    const tolta = this.lista.splice(this.attiva, 1)[0];
    this.attiva = Math.min(this.attiva, this.lista.length - 1);
    this._mostra(); this.alCambio();
    this.avviso(`Variante «${tolta.nome}» eliminata.`);
  }

  // ---------- Confronto affiancato ----------
  get inConfronto() { return !this.confronto.hidden; }
  chiudiConfronto() { this.confronto.hidden = true; this.confronto.innerHTML = ''; }
  alternaConfronto() {
    if (this.inConfronto) { this.chiudiConfronto(); this._costruisci(); return; }
    if (!this.pronta) return;
    if (this.lista.length < 2) { this.avviso('Per confrontare serve almeno una seconda variante: creala con «Nuova».'); return; }
    this.raccogli();
    this.confronto.hidden = false;
    this._disegnaConfronto();
    this._costruisci();
  }
  _disegnaConfronto() {
    const c = this.confronto, n = this.lista.length, sorgente = this.visore.img && this.visore.img.sorgenteAnteprima;
    if (!sorgente) return;
    const colonne = n <= 1 ? 1 : n <= 4 ? 2 : 3, righe = Math.ceil(n / colonne), spazio = 12, etichetta = 30;
    const cw = (c.clientWidth - spazio * (colonne + 1)) / colonne, ch = (c.clientHeight - spazio * (righe + 1)) / righe - etichetta;
    const dpr = window.devicePixelRatio || 1;
    c.style.gridTemplateColumns = `repeat(${colonne}, 1fr)`;
    c.innerHTML = this.lista.map((v, i) => `<button type="button" class="tessera${i === this.attiva ? ' sel' : ''}" data-i="${i}"><canvas></canvas><span>${esc(v.nome)}</span></button>`).join('');
    [...c.querySelectorAll('canvas')].forEach((tela, i) => {
      const v = this.lista[i], d = dimensioniVariante(v, this.w, this.h);
      const s = Math.min(cw / d.w, ch / d.h), lw = Math.max(1, Math.floor(d.w * s)), lh = Math.max(1, Math.floor(d.h * s));
      tela.style.width = lw + 'px'; tela.style.height = lh + 'px';
      tela.width = Math.round(lw * dpr); tela.height = Math.round(lh * dpr);
      disegnaVariante(tela.getContext('2d'), sorgente, v, this.w, this.h, tela.width, tela.height,
        { guide: this.guide.visibili ? v.guide : null, alone: this.guide.alone, fattore: dpr });
    });
  }

  // ---------- Esportazione ----------
  _opzioniResa(v) {
    const r = this.visore.riquadro();
    return { tipo: this.opz.tipo, qualita: this.opz.qualita, latoLungo: this.opz.latoLungo, guide: this.opz.guide ? v.guide : null, alone: this.guide.alone, larghezzaSchermo: r ? r.w : 0 };
  }
  async esporta(tutte) {
    if (!this.pronta) return;
    const intera = this.visore.img.intera;
    if (!intera) { this.avviso('Questa foto non è disponibile a piena risoluzione: non posso esportarla.', 4000); return; }
    this.raccogli();
    const sorgente = this.nomeSorgente(), unica = this.lista.length === 1;
    try {
      if (!tutte) {
        const v = this.lista[this.attiva];
        this.avviso('Preparo il file…', 0);
        const r = await Esporta.rendi(intera, v, this.w, this.h, this._opzioniResa(v));
        const nome = await Esporta.salvaUno(r.blob, Esporta.nomeFile(sorgente, v.nome, this.opz.tipo, unica), this.opz.tipo);
        this.avviso(nome ? `Esportata ${r.w} × ${r.h} px in «${nome}».` : 'Esportazione annullata.', 4000);
      } else {
        // La cartella si chiede subito, finché vale il gesto dell'utente.
        let cartella = null;
        if ('showDirectoryPicker' in window) {
          try { cartella = await window.showDirectoryPicker({ id: 'velum-esporta', mode: 'readwrite' }); }
          catch (e) { if (e.name === 'AbortError') { this.avviso('Esportazione annullata.'); return; } }
        }
        const file = [];
        for (const [i, v] of this.lista.entries()) {
          this.avviso(`Preparo ${i + 1} di ${this.lista.length}…`, 0);
          const r = await Esporta.rendi(intera, v, this.w, this.h, this._opzioniResa(v));
          file.push({ blob: r.blob, nome: Esporta.nomeFile(sorgente, v.nome, this.opz.tipo, false) });
        }
        const scritti = cartella ? await Esporta.salvaMolti(file, cartella) : await Esporta.salvaMolti(file, null);
        this.avviso(scritti ? `Esportati ${scritti.length} file${cartella ? ` in «${cartella.name}»` : ''}.` : 'Esportazione annullata.', 4000);
      }
    } catch (e) { this.avviso('Esportazione non riuscita: ' + (e && e.message ? e.message : 'errore sconosciuto'), 6000); }
  }

  // ---------- Pannelli ----------
  _costruisci() {
    const ok = this.pronta, dis = ok ? '' : ' disabled', v = this.lista[this.attiva];
    this.pannello.innerHTML = `<h2>Varianti</h2>
      <div class="campo"><span>Variante</span><select data-a="seleziona" aria-label="Variante"${dis}>${this.lista.map((x, i) => `<option value="${i}"${i === this.attiva ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></div>
      <label class="campo"><span>Nome</span><input type="text" data-a="nome" maxlength="60" value="${esc(v.nome)}"${dis}></label>
      <div class="bottoni terna">
        <button type="button" data-a="nuova" title="Nuova variante, copia di questa"${dis}>${icona('variante-nuova', 16)}Nuova</button>
        <button type="button" data-a="elimina"${ok && this.lista.length > 1 ? '' : ' disabled'}>${icona('cestino', 16)}Elimina</button>
        <button type="button" data-a="confronta" title="Confronta le varianti affiancate (V)" aria-pressed="${this.inConfronto}"${dis}>${icona('confronta', 16)}Confronta</button>
      </div>`;
    const o = this.opz;
    this.pannelloEsporta.innerHTML = `<h2>Esporta</h2>
      <label class="campo"><span>Formato</span><select data-e="tipo"${dis}>${Object.entries(Esporta.TIPI_FILE).map(([k, t]) => `<option value="${k}"${k === o.tipo ? ' selected' : ''}>${t.nome}</option>`).join('')}</select></label>
      <label class="campo"><span>Qualità</span><input type="range" data-e="qualita" min="0.5" max="1" step="0.01" value="${o.qualita}"${dis || (o.tipo === 'png' ? ' disabled' : '')}><output>${Math.round(o.qualita * 100)}</output></label>
      <label class="campo"><span>Lato lungo</span><input type="number" data-e="latoLungo" min="64" max="16000" step="1" placeholder="pieno" value="${esc(o.latoLungo)}"${dis}><span class="tenue">px</span></label>
      <label class="campo spunta"><input type="checkbox" data-e="guide" ${o.guide ? 'checked' : ''}${dis}><span>Imprimi le guide</span></label>
      <div class="bottoni">
        <button type="button" data-a="esporta" class="primario"${dis}>${icona('esporta')}Esporta</button>
        <button type="button" data-a="esporta-tutte"${ok && this.lista.length > 1 ? '' : ' disabled'}>Tutte le varianti</button>
      </div>`;
  }

  _eventi() {
    this.pannello.addEventListener('click', e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      if (b.dataset.a === 'nuova') this.nuova();
      else if (b.dataset.a === 'confronta') this.alternaConfronto();
      else if (b.dataset.a === 'elimina') {
        // Secondo clic entro tre secondi per confermare.
        if (b.dataset.conferma) this.elimina();
        else { b.dataset.conferma = '1'; b.textContent = 'Confermi?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.conferma; b.textContent = 'Elimina'; } }, 3000); }
      }
    });
    this.pannello.addEventListener('change', e => {
      if (e.target.dataset.a === 'seleziona') this.seleziona(+e.target.value);
      else if (e.target.dataset.a === 'nome') this.rinomina(e.target.value);
    });
    this.pannelloEsporta.addEventListener('click', e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      this.esporta(b.dataset.a === 'esporta-tutte');
    });
    const opzione = (e, fine) => {
      const c = e.target.dataset.e; if (!c) return;
      if (c === 'guide') this.opz.guide = e.target.checked;
      else if (c === 'qualita') { this.opz.qualita = parseFloat(e.target.value) || 0.92; e.target.nextElementSibling.textContent = Math.round(this.opz.qualita * 100); }
      else if (c === 'latoLungo') { const n = parseInt(e.target.value, 10); this.opz.latoLungo = Number.isFinite(n) && n > 0 ? Math.min(16000, n) : ''; }
      else this.opz[c] = e.target.value;
      try { localStorage.setItem(CHIAVE_ESPORTA, JSON.stringify(this.opz)); } catch { /* facoltativo */ }
      if (fine && c === 'tipo') this._costruisci();
    };
    this.pannelloEsporta.addEventListener('input', e => opzione(e, false));
    this.pannelloEsporta.addEventListener('change', e => opzione(e, true));
    this.confronto.addEventListener('click', e => {
      const t = e.target.closest('.tessera'); if (!t) return;
      const i = +t.dataset.i; this.chiudiConfronto();
      if (i !== this.attiva) this.seleziona(i); else this._costruisci();
    });
  }
}
