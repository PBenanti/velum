// Griglia delle miniature e striscia in basso. Entrambe disegnano solo ciò che è visibile,
// così una cartella con migliaia di foto si sfoglia senza attese.
import { COLORI } from './catalogo.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CELLA = { w: 188, h: 178, spazio: 10, bordo: 14 };
const PASSO_STRISCIA = 104;

export class Griglia {
  constructor({ griglia, striscia, miniature, catalogo, voci, indice, apri }) {
    Object.assign(this, { el: griglia, elS: striscia, miniature, catalogo, voci, indice, apri });
    this.sel = 0; this._richiesto = false;
    this.el.innerHTML = '<div class="griglia-interno"></div>';
    this.interno = this.el.firstElementChild;
    this.elS.innerHTML = '<div class="striscia-interno"></div>';
    this.internoS = this.elS.firstElementChild;
    this.el.addEventListener('scroll', () => this._programma());
    this.elS.addEventListener('scroll', () => this._programma());
    new ResizeObserver(() => this._programma()).observe(this.el);
    new ResizeObserver(() => this._programma()).observe(this.elS);
    this.el.addEventListener('click', e => { const c = e.target.closest('[data-i]'); if (c) { this.sel = +c.dataset.i; this._programma(); } });
    this.el.addEventListener('dblclick', e => { const c = e.target.closest('[data-i]'); if (c) this.conferma(+c.dataset.i); });
    this.elS.addEventListener('click', e => { const c = e.target.closest('[data-i]'); if (c) this.apri(+c.dataset.i); });
    // La rotella verticale scorre la striscia in orizzontale.
    this.elS.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { this.elS.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  }

  get aperta() { return !this.el.hidden; }
  get strisciaVisibile() { return !this.elS.hidden; }
  voceSel() { return this.voci()[this.sel] || null; }

  apriGriglia() { this.el.hidden = false; this.sel = Math.max(0, this.indice()); this._disegnaGriglia(); this._mostraSel(); }
  chiudiGriglia() { this.el.hidden = true; }
  alternaGriglia() { if (this.aperta) this.chiudiGriglia(); else this.apriGriglia(); }
  conferma(i = this.sel) { this.chiudiGriglia(); this.apri(i); }
  alternaStriscia(stato = this.elS.hidden) { this.elS.hidden = !stato; if (stato) { this._disegnaStriscia(); this.segui(); } }

  aggiorna() { this.sel = Math.min(this.sel, Math.max(0, this.voci().length - 1)); this._programma(); }
  _programma() { if (this._richiesto) return; this._richiesto = true; requestAnimationFrame(() => { this._richiesto = false; if (this.aperta) this._disegnaGriglia(); if (this.strisciaVisibile) this._disegnaStriscia(); }); }

  _colonne() { return Math.max(1, Math.floor((this.el.clientWidth - 2 * CELLA.bordo + CELLA.spazio) / (CELLA.w + CELLA.spazio))); }
  _segni(v) {
    const m = this.catalogo.meta(v);
    return (m.colore ? `<i class="banda" style="background:${COLORI[m.colore] || 'transparent'}"></i>` : '')
      + (m.bandiera === 1 ? '<b class="segno scelta" title="Scelta">✓</b>' : m.bandiera === -1 ? '<b class="segno scartata" title="Scartata">✕</b>' : '')
      + (v.raw ? '<b class="segno raw" title="Coppia RAW e JPEG">RAW</b>' : '') + (m.ricetta ? '<b class="segno mod" title="Foto modificata">●</b>' : '');
  }
  _immagine(v, i, dove) {
    const u = this.miniature.pronta(v);
    if (!u) this.miniature.chiedi(v).then(url => { if (!url) return; const img = dove.querySelector(`[data-i="${i}"] img`); if (img && this.voci()[i] === v) { img.src = url; img.hidden = false; } });
    return `<img alt="" draggable="false" ${u ? `src="${u}"` : 'hidden'}>`;
  }

  _disegnaGriglia() {
    const voci = this.voci(), n = voci.length, col = this._colonne(), passoY = CELLA.h + CELLA.spazio;
    const righe = Math.ceil(n / col);
    this.interno.style.height = (righe * passoY + 2 * CELLA.bordo) + 'px';
    const prima = Math.max(0, Math.floor((this.el.scrollTop - CELLA.bordo) / passoY) - 1), ultima = Math.min(righe - 1, prima + Math.ceil(this.el.clientHeight / passoY) + 2);
    const larg = this.el.clientWidth - 2 * CELLA.bordo, x0 = CELLA.bordo + Math.max(0, (larg - (col * (CELLA.w + CELLA.spazio) - CELLA.spazio)) / 2);
    let h = '';
    for (let r = prima; r <= ultima; r++) for (let c = 0; c < col; c++) {
      const i = r * col + c; if (i >= n) break;
      const v = voci[i], m = this.catalogo.meta(v);
      h += `<div class="cella${i === this.sel ? ' sel' : ''}${m.bandiera === -1 ? ' scartata' : ''}" data-i="${i}" style="transform:translate(${Math.round(x0 + c * (CELLA.w + CELLA.spazio))}px,${CELLA.bordo + r * passoY}px)" title="${esc(v.percorso)}">
        <div class="miniatura">${this._immagine(v, i, this.interno)}${this._segni(v)}</div>
        <div class="nome-cella">${esc(v.nome)}</div><div class="stelle-cella" aria-label="Voto ${m.voto}">${'★'.repeat(m.voto)}<span>${'★'.repeat(5 - m.voto)}</span></div></div>`;
    }
    this.interno.innerHTML = h || '<p class="vuota">Nessuna foto passa i filtri.</p>';
  }
  _mostraSel() {
    const col = this._colonne(), y = CELLA.bordo + Math.floor(this.sel / col) * (CELLA.h + CELLA.spazio);
    if (y < this.el.scrollTop) this.el.scrollTop = y - CELLA.bordo;
    else if (y + CELLA.h > this.el.scrollTop + this.el.clientHeight) this.el.scrollTop = y + CELLA.h + CELLA.bordo - this.el.clientHeight;
    this._programma();
  }
  // Tasti nella griglia: restituisce true se il tasto è stato usato.
  tasto(e) {
    const n = this.voci().length, col = this._colonne(), pagina = Math.max(1, Math.floor(this.el.clientHeight / (CELLA.h + CELLA.spazio))) * col;
    const vai = i => { this.sel = Math.max(0, Math.min(n - 1, i)); this._mostraSel(); };
    switch (e.key) {
      case 'ArrowLeft': vai(this.sel - 1); return true;
      case 'ArrowRight': vai(this.sel + 1); return true;
      case 'ArrowUp': vai(this.sel - col); return true;
      case 'ArrowDown': vai(this.sel + col); return true;
      case 'PageUp': vai(this.sel - pagina); return true;
      case 'PageDown': vai(this.sel + pagina); return true;
      case 'Home': vai(0); return true;
      case 'End': vai(n - 1); return true;
      case 'Enter': case ' ': if (n) this.conferma(); return true;
      case 'Escape': this.chiudiGriglia(); return true;
    }
    return false;
  }

  _disegnaStriscia() {
    const voci = this.voci(), n = voci.length, corrente = this.indice();
    this.internoS.style.width = (n * PASSO_STRISCIA + 8) + 'px';
    const prima = Math.max(0, Math.floor(this.elS.scrollLeft / PASSO_STRISCIA) - 2), ultima = Math.min(n - 1, prima + Math.ceil(this.elS.clientWidth / PASSO_STRISCIA) + 4);
    let h = '';
    for (let i = prima; i <= ultima; i++) {
      const v = voci[i], m = this.catalogo.meta(v);
      h += `<button type="button" class="fotogramma${i === corrente ? ' sel' : ''}${m.bandiera === -1 ? ' scartata' : ''}" data-i="${i}" style="transform:translateX(${4 + i * PASSO_STRISCIA}px)" title="${esc(v.percorso)}" aria-label="${esc(v.nome)}"${i === corrente ? ' aria-current="true"' : ''}>${this._immagine(v, i, this.internoS)}${this._segni(v)}${m.voto ? `<b class="voto-fotogramma">${m.voto}★</b>` : ''}</button>`;
    }
    this.internoS.innerHTML = h;
  }
  // Porta la foto corrente al centro della striscia.
  segui() {
    if (!this.strisciaVisibile) return;
    const i = this.indice(); if (i < 0) return;
    const x = 4 + i * PASSO_STRISCIA, sx = this.elS.scrollLeft, w = this.elS.clientWidth;
    if (x < sx + PASSO_STRISCIA || x + PASSO_STRISCIA > sx + w - PASSO_STRISCIA) this.elS.scrollLeft = x - w / 2 + PASSO_STRISCIA / 2;
    this._programma();
  }
}
