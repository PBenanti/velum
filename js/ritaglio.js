// Editor non distruttivo: ritaglio, rotazione fine, raddrizzamento, passi di 90°, specchio, cronologia.
// Lavora solo su una descrizione geometrica (vedi geometria.js): l'immagine non viene mai modificata.
import { icona } from './icone.js';
import * as G from './geometria.js';
import { coefficienti, regolaNeutra, eNeutra } from './aspetto.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class Editor {
  constructor({ visore, svg, pannello, alCambio, avviso }) {
    this.visore = visore; this.svg = svg; this.pannello = pannello;
    this.alCambio = alCambio || (() => {}); this.avviso = avviso || (() => {});
    this.geo = G.geoPredefinita(); this.w = 0; this.h = 0;
    this.attivo = false; this.livella = false; this.convergenti = false; this._linee = [];
    this.storia = []; this.passo = -1;
    this._presa = null; this._base = null; this._linea = null;
    this._costruisci();
    this._eventi();
  }

  get pronta() { return this.w > 0 && this.h > 0 && !!this.visore.img; }
  get modificata() { return !G.eIdentita(this.geo); }

  // ---------- Stato ----------
  carica(variante, w, h) {
    this.w = w; this.h = h;
    this.geo = G.deserializza(variante, w, h);
    this.storia = [JSON.stringify(this.geo)]; this.passo = 0;
    this.livella = false; this.convergenti = false; this._linee = []; this._base = null;
    this.applica(true);
  }
  svuota() { this.w = this.h = 0; this.attivo = false; this.svg.innerHTML = ''; this._sincronizza(); }
  esporta() { return G.serializza(this.geo, this.w, this.h); }

  applica(adatta = false) {
    if (!this.pronta) { this._sincronizza(); return; }
    const v = this.attivo ? G.vistaModifica(this.geo, this.w, this.h) : G.vistaNormale(this.geo, this.w, this.h);
    this.visore.aspetto = coefficienti(this.geo.regola);
    this.visore.margine = this.attivo ? 44 : 16;      // in modifica servono spazio per maniglie e misure
    this.visore.geometria(v.H, v.w, v.h, !this.attivo, adatta);
    this._sincronizza();
    this.disegna();
  }

  _registra() {
    const s = JSON.stringify(this.geo);
    if (s === this.storia[this.passo]) return;
    this.storia = this.storia.slice(0, this.passo + 1); this.storia.push(s);
    if (this.storia.length > 200) this.storia.shift();
    this.passo = this.storia.length - 1;
    this._sincronizza();
    this.alCambio();
  }
  _vai(passo) {
    if (passo < 0 || passo >= this.storia.length) return;
    this.passo = passo; this.geo = JSON.parse(this.storia[passo]);
    this.applica(true); this.alCambio();
  }
  annulla() { this._vai(this.passo - 1); }
  ripeti() { this._vai(this.passo + 1); }

  _muta(geo, adatta = true) { this.geo = geo; this.applica(adatta); this._registra(); }

  // ---------- Comandi ----------
  alterna(stato = !this.attivo) {
    if (!this.pronta) return;
    this.attivo = stato; this.livella = false; this.convergenti = false; this._linee = [];
    this.applica(true);
  }
  ruota(senso) { if (this.pronta) this._muta(G.ruota90(this.geo, senso)); }
  specchia(asse) { if (this.pronta) this._muta(G.specchia(this.geo, asse)); }
  formato(nome) { if (this.pronta) this._muta(G.conFormato(this.geo, nome, this.w, this.h), !this.attivo); }
  scambia() {
    if (!this.pronta) return;
    const a = G.proporzione(this.geo, this.w, this.h);
    if (!a || this.geo.formato === 'originale') { this.avviso('Scegli prima un formato da scambiare.'); return; }
    this._muta(G.conFormato(this.geo, this.geo.formato, this.w, this.h, !(a < 1)), !this.attivo);
  }
  angolo(gradi, fine) {
    if (!this.pronta) return;
    if (!this._base) this._base = this.geo;
    this.geo = G.conAngolo(this._base, gradi, this.w, this.h);
    this.applica(true);
    if (fine) { this._base = null; this._registra(); }
  }
  // Correzione prospettica: come l'angolo, si vede mentre si trascina e si registra alla fine.
  prospettiva(campo, valore, fine) {
    if (!this.pronta) return;
    if (!this._base) this._base = this.geo;
    const v = Math.round(+valore) || 0;
    this.geo = G.conProspettiva(this._base, campo === 'pv' ? v : this.geo.pv || 0, campo === 'po' ? v : this.geo.po || 0, this.w, this.h);
    this._base = { ...this._base, pv: this.geo.pv, po: this.geo.po };
    this.applica(true);
    if (fine) { this._base = null; this._registra(); }
  }
  originale() { if (this.pronta) this._muta(G.geoPredefinita()); }
  // Regolazioni di base. Mentre si trascina il cursore si vede subito; nella cronologia entra il valore finale.
  regola(campo, valore, fine = true) {
    if (!this.pronta) return;
    this.geo = { ...this.geo, regola: { ...(this.geo.regola || regolaNeutra()), [campo]: campo === 'bn' ? !!valore : Math.max(-100, Math.min(100, Math.round(+valore) || 0)) } };
    this.visore.aspetto = coefficienti(this.geo.regola); this.visore.ridisegna(); this._sincronizza();
    if (fine) this._registra(); else this.alAnteprima && this.alAnteprima();
  }
  azzeraRegola() { if (this.pronta && !eNeutra(this.geo.regola)) this._muta({ ...this.geo, regola: regolaNeutra() }, false); }
  raddrizza() {
    if (!this.pronta) return;
    if (!this.attivo) this.alterna(true);
    this.livella = !this.livella; this.convergenti = false; this._linee = [];
    if (this.livella) this.avviso('Traccia una linea lungo l\'orizzonte o lungo una verticale.', 3500);
    this._sincronizza(); this.disegna();
  }

  // Prospettiva tracciando due linee che nella realtà sono parallele (due spigoli di un edificio, due cornicioni).
  lineeConvergenti() {
    if (!this.pronta) return;
    if (!this.attivo) this.alterna(true);
    this.convergenti = !this.convergenti; this.livella = false; this._linee = []; this._linea = null;
    if (this.convergenti) this.avviso('Traccia due linee lungo due spigoli che dovrebbero essere paralleli: due verticali oppure due orizzontali.', 5000);
    this._sincronizza(); this.disegna();
  }

  // ---------- Coordinate ----------
  _ritaglio() { return G.ritaglioEffettivo(this.geo, this.w, this.h); }
  _orientate() { return G.dimOrientata(this.w, this.h, this.geo.k); }
  _ingombro() { return G.ingombro(G.posa(this.geo, this.w, this.h), ...this._orientate()); }
  // Rettangolo del ritaglio in pixel dello schermo (solo in modifica).
  _aSchermo(c) {
    const [, , ox, oy] = this._ingombro();
    const [x, y] = this.visore.aSchermo(c.cx - c.w / 2 + ox, c.cy - c.h / 2 + oy);
    return { x, y, w: c.w * this.visore.scala, h: c.h * this.visore.scala };
  }
  _daEvento(e) {
    const r = this.svg.getBoundingClientRect(), [, , ox, oy] = this._ingombro();
    const [dx, dy] = this.visore.daSchermo(e.clientX - r.left, e.clientY - r.top);
    return { x: dx - ox, y: dy - oy, sx: e.clientX - r.left, sy: e.clientY - r.top };
  }
  // Rettangolo su cui disegnare le guide: il ritaglio in corso, oppure il documento.
  riquadroGuide() {
    if (!this.pronta) return null;
    return this.attivo ? this._aSchermo(this._ritaglio()) : this.visore.riquadro();
  }

  // ---------- Disegno della cornice ----------
  disegna() {
    const svg = this.svg;
    if (!this.attivo || !this.pronta) { if (svg.childNodes.length) svg.innerHTML = ''; return; }
    const W = svg.clientWidth, H = svg.clientHeight;
    svg.setAttribute('viewBox', `0 0 ${W || 1} ${H || 1}`);
    const c = this._ritaglio(), s = this._aSchermo(c), n = v => v.toFixed(1);
    let h = `<path class="velo" fill-rule="evenodd" d="M0 0H${W}V${H}H0ZM${n(s.x)} ${n(s.y)}h${n(s.w)}v${n(s.h)}h${n(-s.w)}Z"/>`;
    h += `<rect class="cornice" data-m="sposta" x="${n(s.x)}" y="${n(s.y)}" width="${n(Math.max(1, s.w))}" height="${n(Math.max(1, s.h))}"/>`;
    const cursori = { '-1,-1': 'nwse', '1,1': 'nwse', '1,-1': 'nesw', '-1,1': 'nesw', '0,-1': 'ns', '0,1': 'ns', '-1,0': 'ew', '1,0': 'ew' };
    for (const hy of [-1, 0, 1]) for (const hx of [-1, 0, 1]) {
      if (!hx && !hy) continue;
      const x = s.x + (hx + 1) / 2 * s.w, y = s.y + (hy + 1) / 2 * s.h;
      h += `<rect class="maniglia" data-hx="${hx}" data-hy="${hy}" x="${n(x - 7)}" y="${n(y - 7)}" width="14" height="14" style="cursor:${cursori[hx + ',' + hy]}-resize"/>`;
    }
    h += `<text class="misure" x="${n(s.x + s.w / 2)}" y="${n(s.y + s.h + 18)}" text-anchor="middle">${Math.round(c.w)} × ${Math.round(c.h)} px</text>`;
    if (this.livella || this.convergenti) {
      h += `<rect class="area-livella" x="0" y="0" width="${W}" height="${H}"/>`;
      for (const l of this._linee) h += `<line class="linea-livella" x1="${n(l.s[0])}" y1="${n(l.s[1])}" x2="${n(l.s[2])}" y2="${n(l.s[3])}"/>`;
      if (this.convergenti) h += `<text class="misure" x="${n(W / 2)}" y="22" text-anchor="middle">${this._linee.length ? 'Seconda linea' : 'Prima linea'}: lungo uno spigolo che dovrebbe essere dritto</text>`;
      if (this._linea) h += `<line class="linea-livella" x1="${n(this._linea.x1)}" y1="${n(this._linea.y1)}" x2="${n(this._linea.x2)}" y2="${n(this._linea.y2)}"/>`;
    }
    svg.innerHTML = h;
  }

  // ---------- Interazione ----------
  _eventi() {
    const svg = this.svg;
    svg.addEventListener('pointerdown', e => {
      if (!this.attivo || e.button !== 0) return;
      const t = e.target, p = this._daEvento(e);
      if (t.classList.contains('area-livella')) this._presa = { tipo: 'livella', p };
      else if (t.classList.contains('maniglia')) this._presa = { tipo: 'lato', hx: +t.dataset.hx, hy: +t.dataset.hy, p, c0: this._ritaglio() };
      else if (t.classList.contains('cornice')) this._presa = { tipo: 'sposta', p, c0: this._ritaglio() };
      else return;
      svg.setPointerCapture(e.pointerId); e.preventDefault();
    });
    svg.addEventListener('pointermove', e => {
      const g = this._presa; if (!g) return;
      const p = this._daEvento(e), [ow, oh] = this._orientate(), ang = G.posa(this.geo, this.w, this.h);
      if (g.tipo === 'livella') { this._linea = { x1: g.p.sx, y1: g.p.sy, x2: p.sx, y2: p.sy }; this.disegna(); return; }
      let c;
      if (g.tipo === 'sposta') {
        // Prima in orizzontale e poi in verticale: così il ritaglio scorre lungo il bordo invece di bloccarsi.
        const c1 = G.verso(g.c0, { ...g.c0, cx: g.c0.cx + p.x - g.p.x }, ang, ow, oh);
        c = G.verso(c1, { ...c1, cy: g.c0.cy + p.y - g.p.y }, ang, ow, oh);
      } else {
        c = G.verso(g.c0, this._ridimensiona(g, p, Math.min(ow, oh) * 0.02), ang, ow, oh);
      }
      this.geo = { ...this.geo, ritaglio: c };
      this.disegna(); this.visore.alCambio();
    });
    const fine = e => {
      const g = this._presa; if (!g) return;
      this._presa = null;
      if (g.tipo === 'livella' && this.convergenti) {
        const l = this._linea; this._linea = null;
        if (l && Math.hypot(l.x2 - l.x1, l.y2 - l.y1) > 24) {
          const p = this._daEvento(e);
          this._linee.push({ s: [l.x1, l.y1, l.x2, l.y2], r: [g.p.x, g.p.y, p.x, p.y] });
          if (this._linee.length === 2) {
            const esito = G.prospettivaDaLinee(this.geo, this.w, this.h, this._linee[0].r, this._linee[1].r);
            this.convergenti = false; this._linee = [];
            if (!esito) { this.avviso('Non riesco a ricavare la prospettiva da queste due linee: tracciale su due spigoli distinti.', 4500); this._sincronizza(); this.disegna(); return; }
            this._muta(esito.geo);
            this.avviso(esito.fuoriScala ? 'La convergenza è più forte di quanto si possa correggere: ho portato il cursore al massimo.' : `Prospettiva ${esito.verticali ? 'verticale' : 'orizzontale'} corretta. Per l'altra direzione ripeti con altre due linee.`, 4500);
            return;
          }
        }
        this._sincronizza(); this.disegna(); return;
      }
      if (g.tipo === 'livella') {
        const l = this._linea; this._linea = null; this.livella = false;
        if (l && Math.hypot(l.x2 - l.x1, l.y2 - l.y1) > 12) {
          let a = Math.atan2(l.y2 - l.y1, l.x2 - l.x1) * 180 / Math.PI;
          a = ((((a + 45) % 90) + 90) % 90) - 45;      // scarto dall'asse più vicino
          this._muta(G.conAngolo(this.geo, this.geo.angolo - a, this.w, this.h));
        } else { this._sincronizza(); this.disegna(); }
        return;
      }
      this._sincronizza(); this._registra();
    };
    svg.addEventListener('pointerup', fine);
    svg.addEventListener('pointercancel', fine);
  }

  _ridimensiona(g, p, minimo) {
    const { hx, hy, c0 } = g, a = G.proporzione(this.geo, this.w, this.h);
    const ax = c0.cx - hx * c0.w / 2, ay = c0.cy - hy * c0.h / 2;      // lato o angolo che resta fermo
    let w = hx ? Math.max(minimo, (p.x - ax) * hx) : c0.w;
    let h = hy ? Math.max(minimo, (p.y - ay) * hy) : c0.h;
    if (a) {
      if (hx && hy) { w = Math.max(w, h * a); h = w / a; }
      else if (hx) h = w / a; else w = h * a;
    }
    return { cx: hx ? ax + hx * w / 2 : c0.cx, cy: hy ? ay + hy * h / 2 : c0.cy, w, h };
  }

  // ---------- Pannello ----------
  _costruisci() {
    const opz = Object.keys(G.FORMATI_RITAGLIO).map(f => `<option value="${esc(f)}">${esc(f === 'libero' ? 'Libero' : f === 'originale' ? 'Originale' : f)}</option>`).join('');
    this.pannello.innerHTML = `<h2>Modifica</h2>
      <div class="bottoni"><button type="button" data-a="alterna" class="largo" title="Ritaglia e ruota (C)" aria-pressed="false">${icona('ritaglio')}Ritaglia e ruota</button><button type="button" data-a="raddrizza" title="Raddrizza tracciando una linea (L)" aria-pressed="false">${icona('raddrizza')}Raddrizza</button></div>
      <div class="campo"><span>Formato</span><select data-a="formato" aria-label="Formato del ritaglio">${opz}</select><button type="button" class="icona" data-a="scambia" title="Scambia verticale e orizzontale (X)" aria-label="Scambia verticale e orizzontale">${icona('scambia')}</button></div>
      <label class="campo"><span>Angolo</span><input type="range" data-a="angolo" min="-45" max="45" step="0.1" value="0"><output data-o="angolo">0,0°</output></label>
      <label class="campo" title="Raddrizza le linee verticali che convergono (edifici ripresi dal basso)"><span>Prosp. verticale</span><input type="range" data-p="pv" min="-100" max="100" step="1" value="0"><output data-o="pv">0</output></label>
      <label class="campo" title="Raddrizza le linee orizzontali che convergono (facciate riprese di lato)"><span>Prosp. orizzontale</span><input type="range" data-p="po" min="-100" max="100" step="1" value="0"><output data-o="po">0</output></label>
      <div class="bottoni"><button type="button" data-a="convergenti" title="Corregge la prospettiva tracciando due linee che nella realtà sono parallele" aria-pressed="false">${icona('convergenti')}Traccia due linee convergenti</button></div>
      <div class="bottoni">
        <button type="button" class="icona" data-a="sx" title="Ruota di 90° a sinistra ([)" aria-label="Ruota di 90° a sinistra">${icona('ruota-sx')}</button>
        <button type="button" class="icona" data-a="dx" title="Ruota di 90° a destra (])" aria-label="Ruota di 90° a destra">${icona('ruota-dx')}</button>
        <button type="button" class="icona" data-a="specchio-o" title="Specchia in orizzontale" aria-label="Specchia in orizzontale">${icona('specchia-o')}</button>
        <button type="button" class="icona" data-a="specchio-v" title="Specchia in verticale" aria-label="Specchia in verticale">${icona('specchia-v')}</button>
      </div>
      <div class="bottoni terna">
        <button type="button" data-a="annulla" title="Annulla (Ctrl+Z)">${icona('annulla', 16)}Annulla</button>
        <button type="button" data-a="ripeti" title="Ripeti (Ctrl+Maiusc+Z)">${icona('ripeti', 16)}Ripeti</button>
        <button type="button" data-a="originale" title="Torna all'originale">${icona('originale', 16)}Originale</button>
      </div>
      <h3 class="con-icona">${icona('luce', 16)}Luce e colore</h3>
      <label class="campo"><span>Luminosità</span><input type="range" data-r="l" min="-100" max="100" step="1" value="0"><output data-o="l">0</output></label>
      <label class="campo"><span>Contrasto</span><input type="range" data-r="c" min="-100" max="100" step="1" value="0"><output data-o="c">0</output></label>
      <label class="campo"><span>Saturazione</span><input type="range" data-r="s" min="-100" max="100" step="1" value="0"><output data-o="s">0</output></label>
      <div class="campo"><label class="spunta-riga"><input type="checkbox" data-r="bn"><span>Bianco e nero</span></label><button type="button" class="piccolo" data-a="azzera-regola" title="Riporta luce e colore ai valori della foto">Azzera</button></div>
      <p class="tenue stato-ricetta" role="status"></p>`;
    const p = this.pannello;
    p.addEventListener('click', e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      ({ alterna: () => this.alterna(), scambia: () => this.scambia(), raddrizza: () => this.raddrizza(), convergenti: () => this.lineeConvergenti(),
         sx: () => this.ruota(-1), dx: () => this.ruota(1), 'specchio-o': () => this.specchia('o'), 'specchio-v': () => this.specchia('v'),
         annulla: () => this.annulla(), ripeti: () => this.ripeti(), originale: () => this.originale(), 'azzera-regola': () => this.azzeraRegola() })[b.dataset.a]();
    });
    p.addEventListener('input', e => { if (e.target.dataset.a === 'angolo') this.angolo(parseFloat(e.target.value), false); else if (e.target.dataset.p) this.prospettiva(e.target.dataset.p, e.target.value, false); else if (e.target.dataset.r && e.target.type === 'range') this.regola(e.target.dataset.r, e.target.value, false); });
    p.addEventListener('change', e => {
      if (e.target.dataset.a === 'angolo') this.angolo(parseFloat(e.target.value), true);
      else if (e.target.dataset.p) this.prospettiva(e.target.dataset.p, e.target.value, true);
      else if (e.target.dataset.r) this.regola(e.target.dataset.r, e.target.type === 'checkbox' ? e.target.checked : e.target.value, true);
      else if (e.target.dataset.a === 'formato') this.formato(e.target.value);
    });
    p.addEventListener('dblclick', e => { if (e.target.dataset.a === 'angolo') this.angolo(0, true); else if (e.target.dataset.p) this.prospettiva(e.target.dataset.p, 0, true); else if (e.target.dataset.r && e.target.type === 'range') this.regola(e.target.dataset.r, 0, true); });
    this._sincronizza();
  }

  stato(testo) { const s = this.pannello.querySelector('.stato-ricetta'); if (s) s.textContent = testo || ''; }

  _sincronizza() {
    const p = this.pannello, q = s => p.querySelector(s), ok = this.pronta;
    for (const el of p.querySelectorAll('button, select, input')) el.disabled = !ok;
    if (!ok) return;
    q('[data-a=alterna]').setAttribute('aria-pressed', String(this.attivo));
    q('[data-a=alterna]').innerHTML = icona('ritaglio') + (this.attivo ? 'Fatto' : 'Ritaglia e ruota');
    q('[data-a=raddrizza]').setAttribute('aria-pressed', String(this.livella));
    q('[data-a=convergenti]').setAttribute('aria-pressed', String(this.convergenti));
    q('[data-a=formato]').value = this.geo.formato;
    if (document.activeElement !== q('[data-a=angolo]') || !this._base) q('[data-a=angolo]').value = this.geo.angolo;
    q('[data-o=angolo]').textContent = this.geo.angolo.toFixed(1).replace('.', ',').replace('-', '−') + '°';
    for (const k of ['pv', 'po']) { const el = q(`input[data-p=${k}]`), v = this.geo[k] || 0; if (document.activeElement !== el || !this._base) el.value = v; q(`[data-o=${k}]`).textContent = (v > 0 ? '+' : '') + String(v).replace('-', '−'); }
    const reg = this.geo.regola || regolaNeutra();
    for (const k of ['l', 'c', 's']) { const el = q(`input[data-r=${k}]`); if (document.activeElement !== el) el.value = reg[k]; q(`[data-o=${k}]`).textContent = (reg[k] > 0 ? '+' : '') + reg[k]; }
    q('input[data-r=bn]').checked = !!reg.bn; q('input[data-r=s]').disabled = !ok || !!reg.bn;
    q('[data-a=azzera-regola]').disabled = !ok || eNeutra(reg);
    q('[data-a=annulla]').disabled = this.passo <= 0;
    q('[data-a=ripeti]').disabled = this.passo >= this.storia.length - 1;
    q('[data-a=originale]').disabled = !this.modificata;
  }
}
