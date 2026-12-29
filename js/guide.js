// Pannello e disegno delle guide di composizione sopra l'immagine.
import { icona } from './icone.js';
import { TIPI, tipo, RADICI, FORMATI, genera, guidaPredefinita, tracciato, nodi, aggancia } from './overlays.js';
import * as importate from './importate.js';

const CHIAVE = 'velum.guide.v1';
export const TAVOLOZZA = ['#ffffff', '#ffcc00', '#33d6ff', '#ff5cc8', '#7dff7a', '#ff5a4d', '#111111'];
const coloreValido = c => /^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
const SOGLIA = 10;      // distanza di aggancio, in pixel dello schermo

export class Guide {
  // svg: livello delle linee; maniglie: livello dei punti trascinabili; pannello: contenitore dei comandi;
  // riquadro(): rettangolo su cui disegnare; interattivo(): le maniglie sono utilizzabili ora?
  constructor({ svg, maniglie, pannello, riquadro, interattivo, avviso }) {
    this.svg = svg; this.svgM = maniglie; this.pannello = pannello; this.riquadro = riquadro;
    this.interattivo = interattivo || (() => true); this.avviso = avviso || (() => {});
    this.elenco = []; this.corrente = -1; this.visibili = true; this.alone = true; this.aggancio = true;
    this.traccia = false; this._presa = null; this._bozza = null;
    this._carica();
    this._costruisci();
    this._eventiManiglie();
    this.disegna();
  }

  _normalizza(g) { return { ...guidaPredefinita(g.tipo), ...g, colore: coloreValido(g.colore) }; }
  _carica() {
    try {
      const s = JSON.parse(localStorage.getItem(CHIAVE) || 'null');
      if (s && Array.isArray(s.elenco)) {
        this.elenco = s.elenco.filter(g => g && tipo(g.tipo)).map(g => this._normalizza(g));
        this.corrente = Math.min(s.corrente ?? -1, this.elenco.length - 1);
        this.visibili = s.visibili !== false; this.alone = s.alone !== false; this.aggancio = s.aggancio !== false;
      }
    } catch { /* senza memoria locale si parte da zero */ }
  }
  _salva() {
    try { localStorage.setItem(CHIAVE, JSON.stringify({ elenco: this.elenco, corrente: this.corrente, visibili: this.visibili, alone: this.alone, aggancio: this.aggancio })); } catch { /* facoltativo */ }
  }
  _cambiato(ricostruisci = true) { this._salva(); if (ricostruisci) this._costruisci(); this.disegna(); if (this.alModifica) this.alModifica(); }

  // Sostituisce l'insieme delle guide (per esempio con quelle salvate nella ricetta di una foto).
  imposta(elenco) {
    if (!Array.isArray(elenco)) return;
    this.elenco = elenco.filter(x => x && tipo(x.tipo)).map(x => this._normalizza(x));
    this.corrente = Math.min(Math.max(this.corrente, this.elenco.length ? 0 : -1), this.elenco.length - 1);
    this.traccia = false;
    this._salva(); this._costruisci(); this.disegna();
  }

  get guidaCorrente() { return this.elenco[this.corrente] || null; }
  // Di ogni guida ce n'è una sola, tranne le importate: una per disegno. La chiave le distingue.
  chiave(g) { return g.tipo === 'immagine' ? 'immagine:' + (g.immagine || '') : g.tipo; }
  nomeDi(g) { if (g.tipo === 'immagine') { const v = importate.trova(g.immagine); return v ? v.nome : 'Guida importata'; } return tipo(g.tipo).nome; }
  indiceDi(id) {
    if (id === 'immagine') return this.elenco.findIndex(g => g.tipo === 'immagine');
    if (id.startsWith('immagine:')) return this.elenco.findIndex(g => g.tipo === 'immagine' && g.immagine === id.slice(9));
    return this.elenco.findIndex(g => g.tipo === id);
  }

  _prossimoColore() {
    const usati = new Set(this.elenco.map(g => g.colore));
    return TAVOLOZZA.find(c => !usati.has(c)) || TAVOLOZZA[this.elenco.length % TAVOLOZZA.length];
  }

  // Aggiunge o toglie una guida dall'insieme di quelle sommate.
  alterna(id) {
    const i = this.indiceDi(id);
    if (i >= 0) { this.elenco.splice(i, 1); this.corrente = Math.min(this.corrente, this.elenco.length - 1); }
    else if (id.startsWith('immagine')) {
      const v = importate.trova(id.slice(9)); if (!v) { this._scegliDisegno(); return; }
      this.elenco.push({ ...guidaPredefinita('immagine', this._prossimoColore()), immagine: v.id, rapporto: v.w / v.h }); this.corrente = this.elenco.length - 1;
    }
    else { this.elenco.push(guidaPredefinita(id, this._prossimoColore())); this.corrente = this.elenco.length - 1; }
    this.visibili = true; this.traccia = false;
    this._cambiato();
  }
  seleziona(id) { const i = this.indiceDi(id); if (i >= 0) { this.corrente = i; this.traccia = false; this._cambiato(); } }

  // Tasto O: la guida corrente passa al tipo successivo (come in Lightroom).
  ciclo(passo = 1) {
    const libero = id => this.indiceDi(id) < 0;
    if (!this.guidaCorrente) { this.alterna('terzi'); return; }
    let i = TIPI.findIndex(t => t.id === this.guidaCorrente.tipo);
    for (let k = 0; k < TIPI.length; k++) {
      i = (i + passo + TIPI.length) % TIPI.length;
      if (libero(TIPI[i].id) && !TIPI[i].importata) break;
    }
    const g = this.guidaCorrente;
    this.elenco[this.corrente] = { ...guidaPredefinita(TIPI[i].id, g.colore), opacita: g.opacita, spessore: g.spessore };
    this.visibili = true; this.traccia = false;
    this._cambiato();
    this.avviso(TIPI[i].nome);
  }

  // Maiusc+O: orientamento successivo della guida corrente.
  orienta() {
    const g = this.guidaCorrente; if (!g) return;
    const o = tipo(g.tipo).orient;
    if (!o) { this.avviso(tipo(g.tipo).interattiva ? 'Questa guida si regola trascinandone i punti.' : 'Questa guida è simmetrica: non ha altri orientamenti.'); return; }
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
    if (!r || !this.visibili || !this.elenco.length) { svg.innerHTML = ''; this._nota(null); this._maniglie(null); return; }
    let html = '', degeneri = [];
    for (const g of this.elenco) {
      const e = genera(g, r);
      if (e.degenere) degeneri.push(this.nomeDi(g));
      const d = tracciato(e.prim), c = coloreValido(g.colore), sp = lim(+g.spessore || 1.5, 0.5, 8);
      const scuro = c.toLowerCase() === '#111111';
      html += `<g opacity="${lim(+g.opacita || 1, 0.05, 1)}" fill="none" stroke-linecap="round" stroke-linejoin="round">`;
      if (this.alone) html += `<path d="${d}" stroke="${scuro ? 'rgba(255,255,255,.6)' : 'rgba(0,0,0,.55)'}" stroke-width="${sp + 2}"/>`;
      html += `<path d="${d}" stroke="${c}" stroke-width="${sp}"/>`;
      for (const q of e.prim) if (q.t === 'i') {
        const im = importate.trova(q.id); if (!im) continue;
        html += `<image href="${im.url}" x="0" y="0" width="${q.w.toFixed(1)}" height="${q.h.toFixed(1)}" preserveAspectRatio="none" transform="translate(${(q.x + (q.so ? q.w : 0)).toFixed(1)} ${(q.y + (q.sv ? q.h : 0)).toFixed(1)}) scale(${q.so ? -1 : 1} ${q.sv ? -1 : 1})"/>`;
      }
      for (const q of e.prim) if (q.t === 'x')
        html += `<text x="${q.x.toFixed(1)}" y="${q.y.toFixed(1)}" fill="${c}" stroke="${scuro ? 'rgba(255,255,255,.75)' : 'rgba(0,0,0,.75)'}" stroke-width="4" paint-order="stroke" font-size="13" font-weight="600" font-family="system-ui, sans-serif">${esc(q.testo)}</text>`;
      html += '</g>';
    }
    if (this._bozza) html += `<line x1="${this._bozza.x1}" y1="${this._bozza.y1}" x2="${this._bozza.x2}" y2="${this._bozza.y2}" stroke="#fff" stroke-width="2" stroke-dasharray="6 5"/>`;
    svg.innerHTML = html;
    this._nota(degeneri.length ? `Su un formato quadrato ${degeneri.join(', ')} ${degeneri.length > 1 ? 'coincidono' : 'coincide'} con diagonali o bordi.` : null);
    this._maniglie(r);
  }
  _nota(testo) {
    const n = this.pannello.querySelector('.nota-guide');
    if (n) { n.textContent = testo || ''; n.hidden = !testo; }
  }

  // ---------- Maniglie delle guide interattive ----------
  _puntiManiglia(g, r) {
    const P = (x, y) => [r.x + x * r.w, r.y + y * r.h];
    if (g.tipo === 'fuga') return g.punti.map((q, i) => ({ k: 'p' + i, xy: P(q.x, q.y) }));
    if (g.tipo === 'orizzonte') {
      const c = P(0.5, g.quota), a = g.inclinazione * Math.PI / 180, braccio = Math.min(r.w * 0.35, 260);
      return [{ k: 'quota', xy: c }, { k: 'inclina', xy: [c[0] + Math.cos(a) * braccio, c[1] + Math.sin(a) * braccio], tondo: false }];
    }
    if (g.tipo === 'linee') return g.segmenti.flatMap((s, i) => [{ k: `s${i}a`, xy: P(s.x1, s.y1) }, { k: `s${i}b`, xy: P(s.x2, s.y2) }]);
    return [];
  }
  _maniglie(r) {
    const m = this.svgM, g = this.guidaCorrente;
    const W = m.clientWidth, H = m.clientHeight;
    m.setAttribute('viewBox', `0 0 ${W || 1} ${H || 1}`);
    if (!r || !g || !tipo(g.tipo).interattiva || !this.interattivo()) { if (m.childNodes.length) m.innerHTML = ''; return; }
    if (this._presa && this._presa.k !== 'nuova') {
      // Durante il trascinamento si spostano le maniglie esistenti, senza ricrearle: la presa del puntatore resta valida.
      for (const p of this._puntiManiglia(g, r)) {
        const el = m.querySelector(`[data-k="${p.k}"]`); if (!el) continue;
        if (el.tagName === 'circle') { el.setAttribute('cx', p.xy[0].toFixed(1)); el.setAttribute('cy', p.xy[1].toFixed(1)); }
        else { el.setAttribute('x', (p.xy[0] - 7).toFixed(1)); el.setAttribute('y', (p.xy[1] - 7).toFixed(1)); el.setAttribute('transform', `rotate(45 ${p.xy[0].toFixed(1)} ${p.xy[1].toFixed(1)})`); }
      }
      return;
    }
    if (this._presa) return;
    let h = '';
    if (g.tipo === 'linee' && this.traccia) h += `<rect class="area-traccia" x="0" y="0" width="${W}" height="${H}"/>`;
    for (const p of this._puntiManiglia(g, r))
      h += p.tondo === false
        ? `<rect class="maniglia-guida" data-k="${p.k}" x="${(p.xy[0] - 7).toFixed(1)}" y="${(p.xy[1] - 7).toFixed(1)}" width="14" height="14" transform="rotate(45 ${p.xy[0].toFixed(1)} ${p.xy[1].toFixed(1)})" stroke="${coloreValido(g.colore)}"/>`
        : `<circle class="maniglia-guida" data-k="${p.k}" cx="${p.xy[0].toFixed(1)}" cy="${p.xy[1].toFixed(1)}" r="8" stroke="${coloreValido(g.colore)}"/>`;
    m.innerHTML = h;
  }
  // Punti a cui agganciare: nodi delle altre guide, angoli e centro del riquadro.
  _bersagli(r) {
    if (!this.aggancio) return { punti: [], y: [] };
    let prim = [];
    for (const g of this.elenco) if (g !== this.guidaCorrente) prim = prim.concat(genera(g, r).prim);
    const punti = nodi(prim);
    punti.push([r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h], [r.x + r.w / 2, r.y + r.h / 2]);
    const y = prim.filter(q => q.t === 'l' && Math.abs(q.y1 - q.y2) < 0.01).map(q => q.y1);
    y.push(r.y + r.h / 2);
    return { punti, y };
  }
  _eventiManiglie() {
    const m = this.svgM;
    const pos = e => { const b = m.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    m.addEventListener('pointerdown', e => {
      const g = this.guidaCorrente, r = this.riquadro(); if (!g || !r || e.button !== 0) return;
      const t = e.target, [x, y] = pos(e);
      if (t.classList.contains('maniglia-guida')) this._presa = { k: t.dataset.k, r, bersagli: this._bersagli(r) };
      else if (t.classList.contains('area-traccia')) this._presa = { k: 'nuova', r, bersagli: this._bersagli(r), x0: x, y0: y };
      else return;
      m.setPointerCapture(e.pointerId); e.preventDefault();
    });
    m.addEventListener('pointermove', e => {
      const p = this._presa, g = this.guidaCorrente; if (!p || !g) return;
      let [x, y] = pos(e); const r = p.r, libero = e.altKey;
      const nx = v => (v - r.x) / r.w, ny = v => (v - r.y) / r.h;
      if (p.k === 'quota') {
        if (!libero) for (const yy of p.bersagli.y) if (Math.abs(yy - y) <= SOGLIA) { y = yy; break; }
        g.quota = lim(ny(y), 0, 1);
      } else if (p.k === 'inclina') {
        const cx = r.x + r.w / 2, cy = r.y + g.quota * r.h;
        let a = Math.atan2(y - cy, x - cx) * 180 / Math.PI;
        if (a > 90) a -= 180; else if (a < -90) a += 180;
        a = lim(a, -45, 45);
        g.inclinazione = !libero && Math.abs(a) < 0.7 ? 0 : Math.round(a * 10) / 10;
      } else {
        if (!libero) [x, y] = aggancia(x, y, p.bersagli.punti, SOGLIA);
        if (p.k === 'nuova') { this._bozza = { x1: p.x0, y1: p.y0, x2: x, y2: y }; }
        else if (p.k[0] === 'p') { const q = g.punti[+p.k.slice(1)]; if (q) { q.x = lim(nx(x), -0.5, 1.5); q.y = lim(ny(y), -0.5, 1.5); } }
        else { const s = g.segmenti[parseInt(p.k.slice(1), 10)], fine = p.k.endsWith('b') ? '2' : '1'; if (s) { s['x' + fine] = lim(nx(x), 0, 1); s['y' + fine] = lim(ny(y), 0, 1); } }
      }
      this.disegna();
    });
    const fine = () => {
      const p = this._presa, g = this.guidaCorrente; if (!p) return;
      this._presa = null;
      if (p.k === 'nuova' && g) {
        const b = this._bozza; this._bozza = null;
        if (b && Math.hypot(b.x2 - b.x1, b.y2 - b.y1) > 8) {
          const r = p.r, n = (v, o, d) => lim((v - o) / d, 0, 1);
          g.segmenti.push({ x1: n(b.x1, r.x, r.w), y1: n(b.y1, r.y, r.h), x2: n(b.x2, r.x, r.w), y2: n(b.y2, r.y, r.h) });
        }
      }
      this._cambiato(true);
    };
    m.addEventListener('pointerup', fine);
    m.addEventListener('pointercancel', fine);
  }

  // ---------- Pannello ----------
  _comandi(g) {
    const t = tipo(g.tipo);
    let h = `<div class="comandi interni">
      <div class="campo"><span>Colore</span><div class="tavolozza">${TAVOLOZZA.map(c => `<button type="button" class="campione${c === g.colore ? ' sel' : ''}" data-colore="${c}" style="background:${c}" aria-label="Colore ${c}"></button>`).join('')}<input type="color" data-campo="colore" value="${coloreValido(g.colore)}" aria-label="Altro colore"></div></div>
      <label class="campo"><span>Opacità</span><input type="range" data-campo="opacita" min="0.1" max="1" step="0.05" value="${g.opacita}"></label>
      <label class="campo"><span>Spessore</span><input type="range" data-campo="spessore" min="0.5" max="6" step="0.5" value="${g.spessore}"></label>`;
    if (t.orient) h += `<div class="campo"><span>Orienta</span><div class="bottoni">
      <button type="button" class="icona" data-inverti="ribaltaO" aria-pressed="${!!g.ribaltaO}" title="Ribalta in orizzontale" aria-label="Ribalta in orizzontale">${icona('ribalta-o')}</button>
      <button type="button" class="icona" data-inverti="ribaltaV" aria-pressed="${!!g.ribaltaV}" title="Ribalta in verticale" aria-label="Ribalta in verticale">${icona('ribalta-v')}</button>
      ${t.orient === 'otto' ? `<button type="button" class="icona" data-inverti="ruota" aria-pressed="${!!g.ruota}" title="Ruota la guida di 90°" aria-label="Ruota la guida di 90°">${icona('ruota-guida')}</button>` : ''}</div></div>`;
    if (t.vera) h += `<label class="campo"><span>Proporzione</span><select data-campo="vera"><option value="0"${g.vera ? '' : ' selected'}>Adattata al ritaglio</option><option value="1"${g.vera ? ' selected' : ''}>Vera, iscritta</option></select></label>`;
    if (g.tipo === 'griglia') h += `<label class="campo"><span>Colonne</span><input type="number" data-campo="colonne" min="1" max="48" value="${g.colonne}"></label><label class="campo"><span>Righe</span><input type="number" data-campo="righe" min="1" max="48" value="${g.righe}"></label>`;
    if (g.tipo === 'centro') h += this._scelta('assi', 'Assi', { entrambi: 'Entrambi', verticale: 'Solo verticale', orizzontale: 'Solo orizzontale' }, g.assi);
    if (g.tipo === 'diagonali') h += `<label class="campo spunta"><input type="checkbox" data-campo="una" ${g.una ? 'checked' : ''}><span>Una sola diagonale</span></label>`;
    if (g.tipo === 'armatura') h += `<label class="campo spunta"><input type="checkbox" data-campo="rombo" ${g.rombo ? 'checked' : ''}><span>Rombo tra i punti medi</span></label><label class="campo spunta"><input type="checkbox" data-campo="mediane" ${g.mediane ? 'checked' : ''}><span>Mediane</span></label>`;
    if (g.tipo === 'simmetria') h += `<label class="campo spunta"><input type="checkbox" data-campo="estesa" ${g.estesa ? 'checked' : ''}><span>Griglia estesa</span></label>`;
    if (g.tipo === 'radice') h += this._scelta('radice', 'Rettangolo', Object.fromEntries(Object.entries(RADICI).map(([k, v]) => [k, v.nome])), g.radice);
    if (g.tipo === 'rabatment') h += this._scelta('lato', 'Quadrato', { entrambi: 'Da entrambi i lati', inizio: 'Da sinistra o dall\'alto', fine: 'Da destra o dal basso' }, g.lato);
    if (g.tipo === 'formati') h += `<div class="campo colonna"><span>Formati</span><div class="spunte">${Object.keys(FORMATI).map(f => `<label><input type="checkbox" data-formato="${esc(f)}" ${g.formati.includes(f) ? 'checked' : ''}>${esc(f)}</label>`).join('')}</div></div>`;
    if (g.tipo === 'immagine') {
      h += `<div class="bottoni"><button type="button" data-az="togli-importata"${g.immagine && importate.trova(g.immagine) ? '' : ' disabled'} title="Cancella il disegno dall'elenco delle guide importate">Elimina il disegno</button></div>
        <p class="tenue">${importate.trova(g.immagine) ? 'Colore e spessore qui non contano, l\'opacità sì.' : 'Questo disegno non è in questo browser: importalo di nuovo, oppure collega la cartella dei dati in cui è conservato.'}</p>`;
    }
    if (g.tipo === 'fuga') h += `<label class="campo"><span>Raggi</span><input type="range" data-campo="raggi" min="4" max="36" step="2" value="${g.raggi}"></label>
      <div class="bottoni"><button type="button" data-az="punto"${g.punti.length >= 2 ? ' disabled' : ''}>Secondo punto</button><button type="button" data-az="togli-punto"${g.punti.length < 2 ? ' disabled' : ''}>Togli il secondo</button></div>
      <p class="tenue">Trascina il punto sull'immagine, anche fuori dal bordo.</p>`;
    if (g.tipo === 'orizzonte') h += `<div class="bottoni"><button type="button" data-az="piano"${g.inclinazione ? '' : ' disabled'}>Rimetti in piano</button><button type="button" data-az="centro">Al centro</button></div>
      <p class="tenue">Il cerchio sposta la linea, il rombo la inclina: l'angolo compare a destra.</p>`;
    if (g.tipo === 'linee') h += `<div class="bottoni"><button type="button" data-az="traccia" aria-pressed="${this.traccia}">Traccia linee</button><button type="button" data-az="togli-linea"${g.segmenti.length ? '' : ' disabled'}>Togli l'ultima</button><button type="button" data-az="svuota"${g.segmenti.length ? '' : ' disabled'}>Togli tutte</button></div>
      <p class="tenue">${g.segmenti.length} ${g.segmenti.length === 1 ? 'linea' : 'linee'}. Gli estremi si trascinano.</p>`;
    if (!t.interattiva) {
      const r = this.riquadro(), e = r ? genera(g, r) : null, ps = e && e.passi;
      if (ps && ps.totale > 1) {
        const k = ps.mostrati, tutta = !Number.isInteger(g.passi) || g.passi >= ps.totale;
        h += `<div class="costruzione"><p class="titolo-costruzione">Costruzione passo per passo</p><div class="bottoni terna">
          <button type="button" data-passo="-1" title="Passo precedente (,)" aria-label="Passo precedente"${!tutta && k <= 0 ? ' disabled' : ''}>${icona('passo-indietro')}</button>
          <button type="button" data-passo="1" title="Passo successivo (.)" aria-label="Passo successivo"${tutta ? ' disabled' : ''}>${icona('passo-avanti')}</button>
          <button type="button" data-passo="0" title="Mostra la guida intera"${tutta ? ' disabled' : ''}>${icona('passo-tutta')}Tutta</button></div>
          <p class="tenue passo-corrente">${tutta ? `Guida intera (${ps.totale} passi). Il passo indietro la smonta, oppure si ricomincia <button type="button" class="collegamento" data-passo="inizio">dal primo passo</button>.` : k === 0 ? `Pronta a cominciare: ${ps.totale} passi.` : `Passo ${k} di ${ps.totale}: ${esc(ps.nomi[k - 1] || '')}.`}</p></div>`;
      }
    }
    return h + '</div>';
  }
  // Guide importate: scelta del file e aggiunta all'elenco.
  _scegliDisegno() {
    const campo = document.createElement('input'); campo.type = 'file'; campo.accept = 'image/png,image/svg+xml,image/webp,.png,.svg,.webp';
    campo.addEventListener('change', () => { if (campo.files && campo.files[0]) this.importa(campo.files[0]); });
    campo.click();
  }
  async importa(file) {
    try {
      const v = await importate.aggiungi(file);
      this.alterna('immagine:' + v.id);
      this.avviso(`«${v.nome}» aggiunta alle guide importate.`, 3000);
      if (this.alImportate) this.alImportate();
      return v;
    } catch (e) { this.avviso(e.message || 'Importazione non riuscita.', 5000); return null; }
  }
  // Stato della costruzione della guida scelta, per chi lo mostra altrove (la barra della lezione).
  statoPassi() {
    const g = this.guidaCorrente, r = this.riquadro(); if (!g || !r) return null;
    const ps = genera(g, r).passi; if (!ps || ps.totale < 2) return null;
    const tutta = !Number.isInteger(g.passi) || g.passi >= ps.totale;
    return { nome: this.nomeDi(g), totale: ps.totale, mostrati: ps.mostrati, tutta, passo: ps.nomi[ps.mostrati - 1] || '' };
  }
  // Costruzione passo per passo della guida scelta: +1 avanti, −1 indietro, 0 tutta, 'inizio' dal primo passo.
  passo(d) {
    const g = this.guidaCorrente, r = this.riquadro(); if (!g || !r) return;
    const e = genera(g, r), ps = e.passi; if (!ps || ps.totale < 2) { this.avviso('Questa guida non si costruisce a passi.', 2500); return; }
    const k = ps.mostrati;
    if (d === 0) g.passi = null;
    else if (d === 'inizio') g.passi = 1;
    else g.passi = Math.max(0, Math.min(ps.totale, k + d));
    if (g.passi !== null && g.passi >= ps.totale) g.passi = null;
    this._cambiato();
    const dopo = genera(g, r).passi;
    this.avviso(g.passi === null ? `${this.nomeDi(g)}: guida intera` : g.passi === 0 ? `${this.nomeDi(g)}: pronta a cominciare` : `${dopo.mostrati} di ${dopo.totale}: ${dopo.nomi[dopo.mostrati - 1] || ''}`, 2200);
  }

  // Piccolo disegno della guida per la sua tessera.
  _glifo(id) {
    const fissi = { linee: 'M40 150L260 60M70 40L210 175', immagine: 'M150 30A70 70 0 1 0 150.1 30M40 170L260 30' };
    let d = fissi[id];
    if (!d) { try { d = tracciato(genera({ ...guidaPredefinita(id), raggi: 8 }, { x: 0, y: 0, w: 300, h: 200 }).prim); } catch { d = ''; } }
    return `<svg width="34" height="22" viewBox="-6 -6 312 212" aria-hidden="true"><rect x="0" y="0" width="300" height="200" fill="none" stroke="currentColor" stroke-width="9" opacity=".4"/><path d="${d}" fill="none" stroke="currentColor" stroke-width="9" stroke-linejoin="round"/></svg>`;
  }
  _costruisci() {
    const p = this.pannello;
    const attivo = document.activeElement;
    const eraAperta = new Set([...p.querySelectorAll('details.famiglia[open]')].map(d => d.dataset.famiglia)), prima = p.querySelector('details.famiglia');
    let h = `<h2>Guide</h2>
      <div class="opzioni-guide">
        <button type="button" data-interruttore="visibili" aria-pressed="${this.visibili}" title="Mostra o nasconde tutte le guide (H)">${icona('occhio', 16)}Visibili</button>
        <button type="button" data-interruttore="alone" aria-pressed="${this.alone}" title="Bordo scuro attorno alle linee, utile in proiezione">${icona('alone', 16)}Alone</button>
        <button type="button" data-interruttore="aggancio" aria-pressed="${this.aggancio}" title="I punti trascinati si agganciano a nodi e linee delle altre guide; Alt lo sospende">${icona('calamita', 16)}Aggancio</label>
      </div>
      <p class="nota-guide" hidden></p>`;
    // Guide attive: una riga ciascuna; quella scelta mostra subito sotto i suoi comandi.
    if (this.elenco.length) {
      h += '<div class="attive">';
      this.elenco.forEach((g, i) => {
        const t = tipo(g.tipo), sel = i === this.corrente;
        const k = esc(this.chiave(g)), nome = esc(this.nomeDi(g));
        h += `<div class="riga-guida${sel ? ' sel' : ''}"><span class="pallino" style="background:${coloreValido(g.colore)}"></span><span class="nome-guida">${nome}</span>
          ${sel ? '' : `<button type="button" class="piccolo nudo" data-seleziona="${k}" aria-label="Regola ${nome}">${icona('cursori', 16)}Regola</button>`}
          <button type="button" class="icona piccolo nudo" data-togli="${k}" aria-label="Togli ${nome}" title="Togli la guida">${icona('togli', 16)}</button></div>`;
        if (sel) h += this._comandi(g);
      });
      h += '</div>';
    } else h += '<p class="tenue" style="margin-bottom:10px">Nessuna guida attiva. Scegline una qui sotto: se ne possono sovrapporre più d\'una.</p>';
    // Tutte le guide, per famiglie richiudibili.
    const famiglie = [...new Set(TIPI.map(t => t.famiglia))];
    famiglie.forEach((f, k) => {
      const tipi = TIPI.filter(t => t.famiglia === f), aperta = prima ? eraAperta.has(f) : (k === 0 || tipi.some(t => this.indiceDi(t.id) >= 0));
      if (tipi.some(t => t.importata)) {
        // Una tessera per ogni disegno importato, più quella che ne aggiunge uno.
        const lista = importate.elenco();
        h += `<details class="famiglia" data-famiglia="${esc(f)}"${aperta || lista.some(v => this.indiceDi('immagine:' + v.id) >= 0) ? ' open' : ''}><summary>${esc(f)} <span>${lista.length}</span></summary><div class="tessere">`;
        for (const v of lista) { const im = importate.trova(v.id); h += `<button type="button" class="tessera-guida" data-tessera="immagine:${esc(v.id)}" aria-pressed="${this.indiceDi('immagine:' + v.id) >= 0}" title="${esc(v.nome)}"><img class="glifo-importata" src="${im.url}" alt="" width="34" height="22"><span>${esc(v.nome)}</span></button>`; }
        h += `<button type="button" class="tessera-guida" data-importa="1" title="Importa un disegno: PNG con trasparenza, SVG o WebP">${icona('piu', 22)}<span>Importa…</span></button></div></details>`;
        return;
      }
      h += `<details class="famiglia" data-famiglia="${esc(f)}"${aperta ? ' open' : ''}><summary>${esc(f)} <span>${tipi.length}</span></summary><div class="tessere">`;
      for (const t of tipi) h += `<button type="button" class="tessera-guida" data-tessera="${t.id}" aria-pressed="${this.indiceDi(t.id) >= 0}" title="${esc(t.nome)}">${this._glifo(t.id)}<span>${esc(t.breve || t.nome)}</span></button>`;
      h += '</div></details>';
    });
    h += '<p class="tenue">O cambia la guida scelta, Maiusc+O la orienta.</p>';
    p.innerHTML = h;
    if (attivo && attivo.dataset && attivo.dataset.tessera) { const b = p.querySelector(`[data-tessera="${attivo.dataset.tessera}"]`); if (b) b.focus(); }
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
      if (b.dataset.passo !== undefined) { const d = b.dataset.passo; this.passo(d === 'inizio' ? d : +d); return; }
      if (b.dataset.importa) { this._scegliDisegno(); return; }
      if (b.dataset.interruttore) { const k = b.dataset.interruttore; this[k] = !this[k]; this._cambiato(); const n = this.pannello.querySelector(`[data-interruttore=${k}]`); if (n) n.focus(); return; }
      if (b.dataset.tessera) { this.alterna(b.dataset.tessera); return; }
      if (b.dataset.togli) { if (this.indiceDi(b.dataset.togli) >= 0) this.alterna(b.dataset.togli); return; }
      if (b.dataset.seleziona) this.seleziona(b.dataset.seleziona);
      else if (b.dataset.colore && g) { g.colore = b.dataset.colore; this._cambiato(); }
      else if (b.dataset.inverti && g) { g[b.dataset.inverti] = !g[b.dataset.inverti]; this._cambiato(); }
      else if (b.dataset.az && g) {
        const az = b.dataset.az;
        if (az === 'togli-importata') {
          if (!b.dataset.conferma) { b.dataset.conferma = '1'; b.textContent = 'Confermi?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.conferma; b.textContent = 'Elimina il disegno'; } }, 3000); return; }
          const id = g.immagine;
          importate.togli(id).then(() => { this.elenco = this.elenco.filter(x => !(x.tipo === 'immagine' && x.immagine === id)); this.corrente = Math.min(this.corrente, this.elenco.length - 1); this._cambiato(); if (this.alImportate) this.alImportate(); });
          return;
        }
        if (az === 'punto') g.punti.push({ x: 0.75, y: 0.45 });
        else if (az === 'togli-punto') g.punti.length = 1;
        else if (az === 'piano') g.inclinazione = 0;
        else if (az === 'centro') g.quota = 0.5;
        else if (az === 'traccia') { this.traccia = !this.traccia; if (this.traccia) this.avviso('Trascina sull\'immagine per tracciare una linea.', 3000); }
        else if (az === 'togli-linea') g.segmenti.pop();
        else if (az === 'svuota') g.segmenti = [];
        this._cambiato();
      }
    });
    const modifica = (e, fine) => {
      const el = e.target, g = this.guidaCorrente;
      if (el.dataset.alterna) { if (fine) this.alterna(el.dataset.alterna); return; }
      if (el.dataset.globale) { this[el.dataset.globale] = el.checked; this._cambiato(false); return; }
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
