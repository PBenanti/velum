// Aula: proiezione su una seconda finestra, puntatore, annotazioni a mano e note del docente.
// La finestra di proiezione riceve l'immagine una volta e poi solo la ricetta, quindi segue i comandi in tempo reale.
import { icona } from './icone.js';
import { disegnaVariante, dimensioniVariante } from './resa.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CHIAVE = 'velum.aula.v1';
const LATO_PROIEZIONE = 4096;     // lato lungo dell'immagine inviata al proiettore
const COLORI_PENNA = ['#ff3c28', '#ffcc00', '#33d6ff', '#ffffff'];

export class Aula {
  constructor({ visore, editor, guide, varianti, pannello, svg, scena, nomeFoto, indice, datiScatto, analisi, avviso, alCambio, anteprima, alStato }) {
    this.anteprima = anteprima || null; this.alStato = alStato || (() => {}); this.bloccataSu = '';
    this.analisi = analisi || (() => 'normale');
    Object.assign(this, { visore, editor, guide, varianti, pannello, svg, scena });
    this.nomeFoto = nomeFoto || (() => ''); this.indice = indice || (() => ''); this.datiScatto = datiScatto || (() => ''); this.avviso = avviso || (() => {}); this.alCambio = alCambio || (() => {});
    this.finestra = null; this.connessa = false; this.bloccata = false; this.nero = false;
    this.penna = false; this.fotoId = 0; this.fotoInviata = null; this._tratto = null; this._inAttesa = false;
    this.opz = { vista: 'singola', sfondo: 'nero', spessore: 1.5, puntatore: true, nome: false, anonimo: false, dati: false, colore: COLORI_PENNA[0] };
    try { Object.assign(this.opz, JSON.parse(localStorage.getItem(CHIAVE) || '{}')); } catch { /* facoltativo */ }
    this.canale = 'BroadcastChannel' in window ? new BroadcastChannel('velum-proiezione') : null;
    if (this.canale) this.canale.onmessage = e => this._messaggio(e.data);
    this._eventi();
    this._costruisci();
    if (this.canale) this.canale.postMessage({ tipo: 'chi-c-e' });      // una proiezione rimasta aperta si ricollega
    setInterval(() => { if (this.finestra && this.finestra.closed) { this.finestra = null; this._scollega(); } }, 1000);
  }

  get pronta() { return this.editor.pronta; }
  _variante() { return this.varianti.lista[this.varianti.attiva] || {}; }
  get annotazioni() { const v = this._variante(); return Array.isArray(v.annotazioni) ? v.annotazioni : []; }

  // ---------- Collegamento ----------
  _messaggio(m) {
    if (!m || typeof m !== 'object') return;
    if (m.tipo === 'pronto') {
      this.connessa = true; this.fotoInviata = m.ha ?? null;
      this._costruisci(); this._inviaTutto(true);
    } else if (m.tipo === 'chiusa') this._scollega();
  }
  _scollega() { if (!this.connessa) return; this.connessa = false; this.fotoInviata = null; this._costruisci(); }

  async apri() {
    if (!this.canale) { this.avviso('Questo browser non permette la finestra di proiezione.', 4000); return; }
    if (this.finestra && !this.finestra.closed) { this.finestra.focus(); return; }
    let dove = 'width=1280,height=720';
    let secondo = false;
    if ('getScreenDetails' in window) {
      try {
        const d = await window.getScreenDetails();
        const altro = d.screens.find(s => s !== d.currentScreen);
        if (altro) { dove = `left=${altro.availLeft},top=${altro.availTop},width=${altro.availWidth},height=${altro.availHeight}`; secondo = true; }
      } catch { /* permesso negato: si apre una finestra normale */ }
    }
    this.finestra = window.open('proiezione.html', 'velum-proiezione', 'popup,' + dove);
    if (!this.finestra) { this.avviso('Il browser ha bloccato la finestra: consenti le finestre a comparsa per Velum.', 6000); return; }
    this.avviso(secondo ? 'Proiezione aperta sul secondo schermo: fai clic su di essa per lo schermo intero.' : 'Proiezione aperta: trascinala sul proiettore e fai clic su di essa per lo schermo intero.', 6000);
  }
  chiudi() {
    if (this.canale) this.canale.postMessage({ tipo: 'chiudi' });
    if (this.finestra && !this.finestra.closed) this.finestra.close();
    this.finestra = null; this._scollega();
  }

  // ---------- Invio ----------
  fotoCambiata() { this.fotoId++; this.penna = false; this._costruisci(); this._inviaTutto(false); this.disegna(); }
  variantiCambiate() { this._costruisci(); this.invia(); this.disegna(); }
  svuota() { this.fotoId++; if (this.connessa && this.canale && !this.bloccata) this.canale.postMessage({ tipo: 'vuota' }); this._costruisci(); this.disegna(); }

  async _inviaTutto(forza) {
    if (!this.connessa || !this.pronta || (this.bloccata && !forza)) return;
    if (this.fotoInviata !== this.fotoId || forza) {
      const img = this.visore.img, id = this.fotoId; if (!img) return;
      const sorgente = img.intera || img.sorgenteAnteprima, lato = Math.max(sorgente.width, sorgente.height);
      try {
        const f = Math.min(1, LATO_PROIEZIONE / lato);
        const bitmap = await createImageBitmap(sorgente, f < 1 ? { resizeWidth: Math.round(sorgente.width * f), resizeHeight: Math.round(sorgente.height * f), resizeQuality: 'high' } : {});
        if (id !== this.fotoId) { bitmap.close(); return; }
        this.canale.postMessage({ tipo: 'immagine', id, bitmap, w: img.w, h: img.h });
        bitmap.close();
        this.fotoInviata = id;
      } catch { this.avviso('Non sono riuscito a inviare l\'immagine alla proiezione.', 4000); return; }
    }
    this._inviaStato();
  }
  // Chiamata a ogni cambiamento: al più un invio per fotogramma.
  invia() {
    if (!this.connessa || this.bloccata || this._inAttesa) return;
    this._inAttesa = true;
    requestAnimationFrame(() => { this._inAttesa = false; if (this.fotoInviata === this.fotoId) this._inviaStato(); else this._inviaTutto(false); });
  }
  _inviaStato() {
    if (!this.connessa || !this.pronta || !this.canale) return;
    const o = this.opz, v = this._variante();
    const corrente = { nome: v.nome, ...this.editor.esporta() };
    const stato = {
      fotoId: this.fotoId, vista: o.vista, sfondo: o.sfondo, nero: this.nero, spessore: o.spessore, puntatore: o.puntatore,
      variante: corrente, guide: this.guide.elenco, guideVisibili: this.guide.visibili, alone: this.guide.alone,
      annotazioni: this.annotazioni, analisi: this.analisi(),
      varianti: o.vista === 'varianti' ? this.varianti.lista.map((x, i) => (i === this.varianti.attiva ? { ...corrente, guide: this.guide.elenco } : x)) : null,
      didascalia: [o.nome ? (o.anonimo ? `Foto ${this.indice()}`.trim() : this.nomeFoto()) : '', o.dati ? this.datiScatto() : ''].filter(Boolean).join('  ·  '),
    };
    try { this.canale.postMessage({ tipo: 'stato', stato: JSON.parse(JSON.stringify(stato)) }); } catch { /* si riproverà al prossimo cambiamento */ }
    this._ultimo = stato; this._disegnaAnteprima();
  }

  blocca(stato = !this.bloccata) {
    this.bloccata = stato; this.bloccataSu = stato ? this.nomeFoto() : ''; this._costruisci();
    if (!stato) this._inviaTutto(false);
    this.avviso(stato ? 'Proiezione bloccata: gli studenti vedono l\'ultima immagine inviata.' : 'Proiezione in diretta.', 2500);
  }
  schermoNero(stato = !this.nero) {
    this.nero = stato; this._costruisci();
    if (this.connessa && this.canale) this._inviaStato();       // lo schermo nero vale anche a proiezione bloccata
  }

  // ---------- Annotazioni ----------
  alternaPenna(stato = !this.penna) {
    if (!this.pronta) return;
    if (stato && this.editor.attivo) this.editor.alterna(false);
    this.penna = stato; this._costruisci(); this.disegna();
    if (stato) this.avviso('Disegna sull\'immagine. Premi di nuovo A per finire.', 2500);
  }
  _salvaAnnotazioni(lista) { this._variante().annotazioni = lista; this.alCambio(); this.invia(); this._costruisci(); this.disegna(); }
  annullaTratto() { const a = this.annotazioni.slice(0, -1); this._salvaAnnotazioni(a); }
  cancellaTratti() { this._salvaAnnotazioni([]); }

  disegna() {
    const svg = this.svg, r = this.pronta && !this.editor.attivo ? this.visore.riquadro() : null;
    const W = svg.clientWidth, H = svg.clientHeight;
    svg.setAttribute('viewBox', `0 0 ${W || 1} ${H || 1}`);
    if (!r) { if (svg.childNodes.length) svg.innerHTML = ''; return; }
    let h = '';
    const tratti = this._tratto ? [...this.annotazioni, this._tratto] : this.annotazioni;
    for (const t of tratti) {
      if (!t.punti || t.punti.length < 2) continue;
      const d = t.punti.map(([x, y], i) => `${i ? 'L' : 'M'}${(r.x + x * r.w).toFixed(1)} ${(r.y + y * r.h).toFixed(1)}`).join('');
      h += `<path d="${d}" fill="none" stroke="rgba(0,0,0,.55)" stroke-width="${(+t.spessore || 3) + 2}" stroke-linecap="round" stroke-linejoin="round"/>`
        + `<path d="${d}" fill="none" stroke="${/^#[0-9a-f]{6}$/i.test(t.colore) ? t.colore : '#ff3c28'}" stroke-width="${+t.spessore || 3}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    if (this.penna) h += `<rect class="area-penna" x="0" y="0" width="${W}" height="${H}"/>`;
    svg.innerHTML = h;
  }

  _eventi() {
    const svg = this.svg;
    const norm = e => { const b = svg.getBoundingClientRect(), r = this.visore.riquadro(); return r ? [(e.clientX - b.left - r.x) / r.w, (e.clientY - b.top - r.y) / r.h] : null; };
    svg.addEventListener('pointerdown', e => {
      if (!this.penna || e.button !== 0 || !e.target.classList.contains('area-penna')) return;
      const p = norm(e); if (!p) return;
      this._tratto = { colore: this.opz.colore, spessore: 3, punti: [p] };
      svg.setPointerCapture(e.pointerId); e.preventDefault();
    });
    svg.addEventListener('pointermove', e => {
      if (!this._tratto) return;
      const p = norm(e), u = this._tratto.punti[this._tratto.punti.length - 1], r = this.visore.riquadro(); if (!p || !r) return;
      if (Math.hypot((p[0] - u[0]) * r.w, (p[1] - u[1]) * r.h) < 2.5) return;
      this._tratto.punti.push(p);
      // Il tratto in corso si vede subito, anche in proiezione.
      this._disegnaTrattoInCorso();
    });
    const fine = () => {
      const t = this._tratto; if (!t) return; this._tratto = null;
      if (t.punti.length > 1) {
        t.punti = t.punti.map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4]);
        this._salvaAnnotazioni([...this.annotazioni, t].slice(-200));
      } else this.disegna();
    };
    svg.addEventListener('pointerup', fine);
    svg.addEventListener('pointercancel', fine);

    // Puntatore: la posizione del mouse sull'immagine, inviata alla proiezione.
    let ultimo = 0;
    this.scena.addEventListener('pointermove', e => {
      if (!this.connessa || this.bloccata || !this.opz.puntatore || !this.pronta || this.editor.attivo) return;
      const ora = performance.now(); if (ora - ultimo < 16) return; ultimo = ora;
      const b = this.scena.getBoundingClientRect(), r = this.visore.riquadro(); if (!r) return;
      const x = (e.clientX - b.left - r.x) / r.w, y = (e.clientY - b.top - r.y) / r.h;
      this.canale.postMessage({ tipo: 'puntatore', x, y, visibile: x >= 0 && x <= 1 && y >= 0 && y <= 1 });
    });
    this.scena.addEventListener('pointerleave', () => { if (this.connessa && this.canale) this.canale.postMessage({ tipo: 'puntatore', visibile: false }); });

    const p = this.pannello;
    p.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const a = b.dataset.a;
      if (a === 'apri') this.apri(); else if (a === 'chiudi') this.chiudi();
      else if (a === 'blocca') this.blocca(); else if (a === 'nero') this.schermoNero();
      else if (a === 'penna') this.alternaPenna(); else if (a === 'annulla-tratto') this.annullaTratto(); else if (a === 'cancella-tratti') this.cancellaTratti();
      else if (b.dataset.vista) this._opzione('vista', b.dataset.vista, true);
      else if (b.dataset.sfondo) this._opzione('sfondo', b.dataset.sfondo, true);
      else if (b.dataset.penna) this._opzione('colore', b.dataset.penna, true);
    });
    p.addEventListener('input', e => {
      const c = e.target.dataset.o;
      if (c === 'spessore') this._opzione('spessore', parseFloat(e.target.value) || 1.5, false);
      else if (c === 'note') { this._variante().note = e.target.value.slice(0, 4000); this.alCambio(); }
    });
    p.addEventListener('change', e => {
      const c = e.target.dataset.o;
      if (c === 'puntatore' || c === 'nome' || c === 'anonimo' || c === 'dati') this._opzione(c, e.target.checked, true);
    });
  }
  _opzione(chiave, valore, ricostruisci) {
    this.opz[chiave] = valore;
    try { localStorage.setItem(CHIAVE, JSON.stringify(this.opz)); } catch { /* facoltativo */ }
    if (ricostruisci) this._costruisci();
    this.invia();
  }
  _disegnaTrattoInCorso() {
    this.disegna();
    if (this.connessa && !this.bloccata && this.canale && this.fotoInviata === this.fotoId) {
      const o = this.annotazioni; this._variante().annotazioni = [...o, this._tratto]; this._inviaStato(); this._variante().annotazioni = o;
    }
  }

  // Piccola copia di ciò che vedono gli studenti: a proiezione bloccata resta ferma sull'ultima immagine inviata.
  _disegnaAnteprima() {
    const c = this.anteprima; if (!c) return;
    c.hidden = !this.connessa; if (!this.connessa) return;
    c.classList.toggle('ferma', this.bloccata || this.nero);
    const ctx = c.getContext('2d'), W = c.width, H = c.height;
    if (this.nero) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); this._anteprimaDi = null; return; }
    if (this.bloccata && this._anteprimaDi) return;
    const img = this.visore.img, s = this._ultimo; if (!img || !s) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = { nero: '#000', grigio: '#555', chiaro: '#ddd' }[s.sfondo] || '#000'; ctx.fillRect(0, 0, W, H);
    try {
      const d = dimensioniVariante(s.variante, img.w, img.h), k = Math.min((W - 8) / d.w, (H - 8) / d.h), larg = d.w * k, alt = d.h * k;
      disegnaVariante(ctx, img.sorgenteAnteprima || img.intera, s.variante, img.w, img.h, larg, alt, { dx: (W - larg) / 2, dy: (H - alt) / 2, guide: s.guideVisibili ? s.guide : null, alone: s.alone, fattore: 0.6 });
      this._anteprimaDi = s.fotoId;
    } catch { /* l'anteprima è un aiuto: se non si disegna, la proiezione non ne risente */ }
  }

  // ---------- Pannello ----------
  _costruisci() {
    this.alStato();
    this._disegnaAnteprima();
    // Mentre si scrive nelle note il pannello non va ricostruito.
    if (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.o === 'note' && this.pannello.contains(document.activeElement)) return;
    const ok = this.pronta, dis = ok ? '' : ' disabled', o = this.opz, v = this._variante(), n = this.annotazioni.length;
    const scelta = (attr, valori, corrente) => Object.entries(valori).map(([k, t]) => `<button type="button" data-${attr}="${k}" aria-pressed="${k === corrente}"${dis}>${esc(t)}</button>`).join('');
    const stato = !this.canale ? 'Proiezione non disponibile in questo browser.'
      : !this.connessa ? 'Nessuna finestra di proiezione aperta.'
      : this.nero ? 'Schermo nero: gli studenti non vedono nulla.'
      : this.bloccata ? 'Bloccata: gli studenti vedono l\'ultima immagine inviata.' : 'In diretta: gli studenti vedono ciò che fai.';
    this.pannello.innerHTML = `<h2>Aula</h2>
      <div class="bottoni">
        ${this.connessa ? '<button type="button" data-a="chiudi">' + icona('chiudi', 16) + 'Chiudi la proiezione</button>' : `<button type="button" data-a="apri" class="primario largo"${this.canale ? '' : ' disabled'}>${icona('proiezione')}Proietta</button>`}
      </div>
      <p class="stato-aula${this.connessa ? (this.bloccata || this.nero ? ' fermo' : ' diretta') : ''}" role="status">${esc(stato)}</p>
      <div class="bottoni">
        <button type="button" data-a="blocca" title="Blocca e sblocca la proiezione (B)" aria-pressed="${this.bloccata}"${this.connessa ? '' : ' disabled'}>${icona('bloccata')}${this.bloccata ? 'Sblocca' : 'Blocca'}</button>
        <button type="button" data-a="nero" title="Schermo nero (N)" aria-pressed="${this.nero}"${this.connessa ? '' : ' disabled'}>${icona('nero')}Schermo nero</button>
      </div>
      <div class="campo colonna"><span>Vista</span><div class="bottoni terna">${scelta('vista', { singola: 'Singola', 'prima-dopo': 'Prima/dopo', varianti: 'Varianti' }, o.vista)}</div></div>
      <div class="campo colonna"><span>Sfondo</span><div class="bottoni terna">${scelta('sfondo', { nero: 'Nero', grigio: 'Grigio', chiaro: 'Chiaro' }, o.sfondo)}</div></div>
      <label class="campo"><span>Linee</span><input type="range" data-o="spessore" min="1" max="4" step="0.25" value="${o.spessore}" title="Spessore delle guide in proiezione"${dis}></label>
      <label class="campo spunta"><input type="checkbox" data-o="puntatore" ${o.puntatore ? 'checked' : ''}><span>Puntatore: il mouse compare in proiezione</span></label>
      <label class="campo spunta"><input type="checkbox" data-o="nome" ${o.nome ? 'checked' : ''}><span>Mostra il nome della foto</span></label>
      <label class="campo spunta"><input type="checkbox" data-o="anonimo" ${o.anonimo ? 'checked' : ''}${o.nome ? '' : ' disabled'}><span>Nome nascosto (foto degli studenti)</span></label>
      <label class="campo spunta"><input type="checkbox" data-o="dati" ${o.dati ? 'checked' : ''}><span>Mostra i dati di scatto</span></label>
      <h3>Annotazioni</h3>
      <div class="bottoni">
        <button type="button" data-a="penna" title="Disegna sull'immagine (A)" aria-pressed="${this.penna}"${dis}>${icona('penna')}Penna</button>
        ${COLORI_PENNA.map(c => `<button type="button" class="campione${c === o.colore ? ' sel' : ''}" data-penna="${c}" style="background:${c}" aria-label="Colore della penna ${c}"></button>`).join('')}
      </div>
      <div class="bottoni">
        <button type="button" data-a="annulla-tratto"${ok && n ? '' : ' disabled'}>Togli l'ultimo</button>
        <button type="button" data-a="cancella-tratti"${ok && n ? '' : ' disabled'}>Togli tutti</button>
      </div>
      <h3>Note del docente</h3>
      <textarea data-o="note" rows="5" maxlength="4000" placeholder="Appunti per questa foto: restano qui, non vanno in proiezione."${dis}>${esc(v.note || '')}</textarea>`;
  }
}
