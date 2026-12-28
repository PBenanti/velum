// Pannello e disegno delle guide di composizione sopra l'immagine.
import { TIPI, tipo, RADICI, FORMATI, genera, guidaPredefinita, tracciato } from './overlays.js';

const CHIAVE = 'velum.guide.v1';
export const TAVOLOZZA = ['#ffffff', '#ffcc00', '#33d6ff', '#ff5cc8', '#7dff7a', '#ff5a4d', '#111111'];
const coloreValido = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class Guide {
  // svg: elemento <svg> sopra la tela; pannello: contenitore dei comandi; riquadro(): rettangolo dell'immagine a schermo
  constructor(svg, pannello, riquadro, avviso) {
    this.svg = svg; this.pannello = pannello; this.riquadro = riquadro; this.avviso = avviso || (() => {});
    this.elenco = []; this.corrente = -1; this.visibili = true; this.alone = true;
    this._carica();
    this._costruisci();
    this.disegna();
  }

  _carica() {
    try {
      const s = JSON.parse(localStorage.getItem(CHIAVE) || 'null');
      if (s && Array.isArray(s.elenco)) {
        this.elenco = s.elenco.filter(g => tipo(g.tipo)).map(g => ({ ...guidaPredefinita(g.tipo), ...g, colore: coloreValido(g.colore) }));
        this.corrente = Math.min(s.corrente ?? -1, this.elenco.length - 1);
        this.visibili = s.visibili !== false; this.alone = s.alone !== false;
      }
    } catch { /* senza memoria locale si parte da zero */ }
  }
  _salva() {
    try { localStorage.setItem(CHIAVE, JSON.stringify({ elenco: this.elenco, corrente: this.corrente, visibili: this.visibili, alone: this.alone })); } catch { /* facoltativo */ }
  }
  _cambiato(ricostruisci = true) { this._salva(); if (ricostruisci) this._costruisci(); this.disegna(); if (this.alModifica) this.alModifica(); }

  // Sostituisce l'insieme delle guide (per esempio con quelle salvate nella ricetta di una foto).
  imposta(elenco) {
    if (!Array.isArray(elenco)) return;
    this.elenco = elenco.filter(x => x && tipo(x.tipo)).map(x => ({ ...guidaPredefinita(x.tipo), ...x, colore: coloreValido(x.colore) }));
    this.corrente = Math.min(Math.max(this.corrente, this.elenco.length ? 0 : -1), this.elenco.length - 1);
    this._salva(); this._costruisci(); this.disegna();
  }

  get guidaCorrente() { return this.elenco[this.corrente] || null; }
  indiceDi(id) { return this.elenco.findIndex(g => g.tipo === id); }

  _prossimoColore() {
    const usati = new Set(this.elenco.map(g => g.colore));
    return TAVOLOZZA.find(c => !usati.has(c)) || TAVOLOZZA[this.elenco.length % TAVOLOZZA.length];
  }

  // Aggiunge o toglie una guida dall'insieme di quelle sommate.
  alterna(id) {
    const i = this.indiceDi(id);
    if (i >= 0) { this.elenco.splice(i, 1); this.corrente = Math.min(this.corrente, this.elenco.length - 1); }
    else { this.elenco.push(guidaPredefinita(id, this._prossimoColore())); this.corrente = this.elenco.length - 1; }
    this.visibili = true;
    this._cambiato();
  }
  seleziona(id) { const i = this.indiceDi(id); if (i >= 0) { this.corrente = i; this._cambiato(); } }

  // Tasto O: la guida corrente passa al tipo successivo (come in Lightroom).
  ciclo(passo = 1) {
    const libero = id => this.indiceDi(id) < 0;
    if (!this.guidaCorrente) { this.alterna('terzi'); return; }
    let i = TIPI.findIndex(t => t.id === this.guidaCorrente.tipo);
    for (let k = 0; k < TIPI.length; k++) {
      i = (i + passo + TIPI.length) % TIPI.length;
      if (libero(TIPI[i].id)) break;
    }
    const g = this.guidaCorrente;
    this.elenco[this.corrente] = { ...guidaPredefinita(TIPI[i].id, g.colore), opacita: g.opacita, spessore: g.spessore };
    this.visibili = true;
    this._cambiato();
    this.avviso(TIPI[i].nome);
  }

  // Maiusc+O: orientamento successivo della guida corrente.
  orienta() {
    const g = this.guidaCorrente; if (!g) return;
    const o = tipo(g.tipo).orient;
    if (!o) { this.avviso('Questa guida è simmetrica: non ha altri orientamenti.'); return; }
    const stati = o === 'otto' ? [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] : [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]];
    const ora = stati.findIndex(s => !!s[0] === !!g.ribaltaO && !!s[1] === !!g.ribaltaV && !!s[2] === !!(o === 'otto' && g.ruota));
    const [a, b, c] = stati[(ora + 1) % stati.length];
    g.ribaltaO = !!a; g.ribaltaV = !!b; g.ruota = !!c;
    this._cambiato();
  }

  mostraNascondi() { this.visibili = !this.visibili; this._cambiato(); this.avviso(this.visibili ? 'Guide visibili' : 'Guide nascoste'); }

  // ---------- Disegno ----------
  disegna() {
    const r = this.riquadro();
    const svg = this.svg;
    const W = svg.clientWidth, H = svg.clientHeight;
    svg.setAttribute('viewBox', `0 0 ${W || 1} ${H || 1}`);
    if (!r || !this.visibili || !this.elenco.length) { svg.innerHTML = ''; this._nota(null); return; }
    let html = '', degeneri = [];
    for (const g of this.elenco) {
      const e = genera(g, r);
      if (e.degenere) degeneri.push(tipo(g.tipo).nome);
      const d = tracciato(e.prim), c = coloreValido(g.colore), sp = Math.max(0.5, Math.min(8, +g.spessore || 1.5));
      const scuro = c.toLowerCase() === '#111111';
      html += `<g opacity="${Math.max(0.05, Math.min(1, +g.opacita || 1))}" fill="none" stroke-linecap="round" stroke-linejoin="round">`;
      if (this.alone) html += `<path d="${d}" stroke="${scuro ? 'rgba(255,255,255,.6)' : 'rgba(0,0,0,.55)'}" stroke-width="${sp + 2}"/>`;
      html += `<path d="${d}" stroke="${c}" stroke-width="${sp}"/>`;
      for (const q of e.prim) if (q.t === 'x')
        html += `<text x="${q.x.toFixed(1)}" y="${q.y.toFixed(1)}" fill="${c}" stroke="${scuro ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.7)'}" stroke-width="3" paint-order="stroke" font-size="12" font-family="system-ui, sans-serif">${esc(q.testo)}</text>`;
      html += '</g>';
    }
    svg.innerHTML = html;
    this._nota(degeneri.length ? `Su un formato quadrato ${degeneri.join(', ')} ${degeneri.length > 1 ? 'coincidono' : 'coincide'} con diagonali o bordi.` : null);
  }
  _nota(testo) {
    const n = this.pannello.querySelector('.nota-guide');
    if (n) { n.textContent = testo || ''; n.hidden = !testo; }
  }

  // ---------- Pannello ----------
  _costruisci() {
    const p = this.pannello, g = this.guidaCorrente;
    let h = '<h2>Guide</h2><div class="elenco-guide">';
    let famiglia = '';
    for (const t of TIPI) {
      if (t.famiglia !== famiglia) { famiglia = t.famiglia; h += `<div class="famiglia">${esc(famiglia)}</div>`; }
      const i = this.indiceDi(t.id), attiva = i >= 0, sel = attiva && i === this.corrente;
      h += `<div class="riga-guida${sel ? ' sel' : ''}">
        <label><input type="checkbox" data-alterna="${t.id}" ${attiva ? 'checked' : ''}><span class="pallino" style="background:${attiva ? coloreValido(this.elenco[i].colore) : 'transparent'}"></span>${esc(t.nome)}</label>
        ${attiva && !sel ? `<button type="button" class="piccolo" data-seleziona="${t.id}" aria-label="Regola ${esc(t.nome)}">Regola</button>` : ''}</div>`;
    }
    h += '</div><p class="nota-guide" hidden></p>';
    if (g) {
      const t = tipo(g.tipo);
      h += `<div class="comandi"><h3>${esc(t.nome)}</h3>
        <div class="campo"><span>Colore</span><div class="tavolozza">${TAVOLOZZA.map(c => `<button type="button" class="campione${c === g.colore ? ' sel' : ''}" data-colore="${c}" style="background:${c}" aria-label="Colore ${c}"></button>`).join('')}<input type="color" data-campo="colore" value="${coloreValido(g.colore)}" aria-label="Altro colore"></div></div>
        <label class="campo"><span>Opacità</span><input type="range" data-campo="opacita" min="0.1" max="1" step="0.05" value="${g.opacita}"></label>
        <label class="campo"><span>Spessore</span><input type="range" data-campo="spessore" min="0.5" max="6" step="0.5" value="${g.spessore}"></label>`;
      if (t.orient) h += `<div class="campo"><span>Orienta</span><div class="bottoni">
        <button type="button" data-inverti="ribaltaO" aria-pressed="${!!g.ribaltaO}" title="Ribalta in orizzontale">&#x2194;</button>
        <button type="button" data-inverti="ribaltaV" aria-pressed="${!!g.ribaltaV}" title="Ribalta in verticale">&#x2195;</button>
        ${t.orient === 'otto' ? `<button type="button" data-inverti="ruota" aria-pressed="${!!g.ruota}" title="Ruota di 90°">90°</button>` : ''}</div></div>`;
      if (t.vera) h += `<label class="campo"><span>Proporzione</span><select data-campo="vera"><option value="0"${g.vera ? '' : ' selected'}>Adattata al ritaglio</option><option value="1"${g.vera ? ' selected' : ''}>Vera, iscritta</option></select></label>`;
      if (g.tipo === 'griglia') h += `<label class="campo"><span>Colonne</span><input type="number" data-campo="colonne" min="1" max="48" value="${g.colonne}"></label><label class="campo"><span>Righe</span><input type="number" data-campo="righe" min="1" max="48" value="${g.righe}"></label>`;
      if (g.tipo === 'centro') h += this._scelta('assi', 'Assi', { entrambi: 'Entrambi', verticale: 'Solo verticale', orizzontale: 'Solo orizzontale' }, g.assi);
      if (g.tipo === 'diagonali') h += `<label class="campo spunta"><input type="checkbox" data-campo="una" ${g.una ? 'checked' : ''}><span>Una sola diagonale</span></label>`;
      if (g.tipo === 'armatura') h += `<label class="campo spunta"><input type="checkbox" data-campo="rombo" ${g.rombo ? 'checked' : ''}><span>Rombo tra i punti medi</span></label><label class="campo spunta"><input type="checkbox" data-campo="mediane" ${g.mediane ? 'checked' : ''}><span>Mediane</span></label>`;
      if (g.tipo === 'radice') h += this._scelta('radice', 'Rettangolo', Object.fromEntries(Object.entries(RADICI).map(([k, v]) => [k, v.nome])), g.radice);
      if (g.tipo === 'rabatment') h += this._scelta('lato', 'Quadrato', { entrambi: 'Da entrambi i lati', inizio: 'Da sinistra o dall\'alto', fine: 'Da destra o dal basso' }, g.lato);
      if (g.tipo === 'formati') h += `<div class="campo colonna"><span>Formati</span><div class="spunte">${Object.keys(FORMATI).map(f => `<label><input type="checkbox" data-formato="${esc(f)}" ${g.formati.includes(f) ? 'checked' : ''}>${esc(f)}</label>`).join('')}</div></div>`;
      h += '</div>';
    }
    h += `<div class="comandi"><label class="campo spunta"><input type="checkbox" data-globale="alone" ${this.alone ? 'checked' : ''}><span>Alone di contrasto</span></label>
      <label class="campo spunta"><input type="checkbox" data-globale="visibili" ${this.visibili ? 'checked' : ''}><span>Guide visibili (H)</span></label>
      <p class="tenue">O cambia la guida selezionata, Maiusc+O la orienta.</p></div>`;
    p.innerHTML = h;
    if (!this._ascolta) { this._ascolta = true; this._eventi(); }
  }
  _scelta(campo, etichetta, opzioni, valore) {
    return `<label class="campo"><span>${esc(etichetta)}</span><select data-campo="${campo}">${Object.entries(opzioni).map(([k, v]) => `<option value="${esc(k)}"${k === valore ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`;
  }

  _eventi() {
    const p = this.pannello;
    p.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const g = this.guidaCorrente;
      if (b.dataset.seleziona) this.seleziona(b.dataset.seleziona);
      else if (b.dataset.colore && g) { g.colore = b.dataset.colore; this._cambiato(); }
      else if (b.dataset.inverti && g) { g[b.dataset.inverti] = !g[b.dataset.inverti]; this._cambiato(); }
    });
    const modifica = (e, fine) => {
      const el = e.target, g = this.guidaCorrente;
      if (el.dataset.alterna) { if (fine) this.alterna(el.dataset.alterna); return; }
      if (el.dataset.globale) { this[el.dataset.globale] = el.checked; this._cambiato(fine); return; }
      if (!g) return;
      if (el.dataset.formato) {
        const f = el.dataset.formato;
        g.formati = Object.keys(FORMATI).filter(k => k === f ? el.checked : g.formati.includes(k));
        this._cambiato(false); return;
      }
      const c = el.dataset.campo; if (!c) return;
      if (el.type === 'checkbox') g[c] = el.checked;
      else if (c === 'vera') g.vera = el.value === '1';
      else if (c === 'colore') g.colore = coloreValido(el.value);
      else if (el.type === 'range' || el.type === 'number') { const v = parseFloat(el.value); if (Number.isFinite(v)) g[c] = v; }
      else g[c] = el.value;
      // Durante il trascinamento di un cursore non si ricostruisce il pannello.
      this._cambiato(fine && el.type !== 'range' && el.type !== 'number');
    };
    p.addEventListener('input', e => modifica(e, false));
    p.addEventListener('change', e => modifica(e, true));
  }
}
