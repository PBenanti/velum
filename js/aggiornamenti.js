// Versione in uso, controllo degli aggiornamenti e passaggio alla versione nuova.
import { VERSIONE, DATA, NOVITA, confronta } from './versione.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dataIt = iso => { const d = new Date(iso + 'T12:00:00'); return isNaN(d) ? iso : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }); };

export class Aggiornamenti {
  // etichetta: pulsante con la versione nella barra; avviso: riga «nuova versione»; dettagli: riquadro nella finestra informazioni
  constructor({ etichetta, avviso, dettagli, primaDiRicaricare }) {
    this.etichetta = etichetta; this.avviso = avviso; this.dettagli = dettagli;
    this.primaDiRicaricare = primaDiRicaricare || (async () => {});
    this.reg = null; this.remota = null; this.ultimoControllo = null; this.errore = null; this.inAttesa = false;
    this.senzaSw = !('serviceWorker' in navigator) || !(location.protocol === 'https:' || location.hostname === 'localhost');
    this._disegna();
    this.avviso.addEventListener('click', e => { if (e.target.closest('[data-a=aggiorna]')) this.aggiorna(); });
    this.dettagli.addEventListener('click', e => {
      if (e.target.closest('[data-a=controlla]')) this.controlla(true);
      if (e.target.closest('[data-a=aggiorna]')) this.aggiorna();
    });
    this._avvia();
  }

  async _avvia() {
    if (!this.senzaSw) {
      try {
        this.reg = await navigator.serviceWorker.register('sw.js');
        const osserva = w => { if (!w) return; w.addEventListener('statechange', () => { if (w.state === 'installed') this._attesa(); }); };
        if (this.reg.waiting) this._attesa();
        osserva(this.reg.installing);
        this.reg.addEventListener('updatefound', () => osserva(this.reg.installing));
        let ricaricato = false;
        const aveva = !!navigator.serviceWorker.controller;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          // Il primo controllo dopo l'installazione non richiede di ricaricare.
          if (!aveva || ricaricato || !this._richiesto) return;
          ricaricato = true; location.reload();
        });
      } catch { this.senzaSw = true; }
    }
    this.controlla(false);
    setInterval(() => this.controlla(false), 10 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - (this.ultimoControllo || 0) > 60 * 1000) this.controlla(false); });
  }

  _attesa() {
    // Una versione nuova è scaricata e aspetta, ma solo se ne esiste già una in uso.
    if (this.reg && this.reg.waiting && navigator.serviceWorker.controller) { this.inAttesa = true; this._disegna(); }
  }

  get nuova() { return (this.remota && confronta(this.remota.versione, VERSIONE) > 0) ? this.remota.versione : null; }
  get stato() {
    if (this.nuova || this.inAttesa) return 'nuova';
    if (this.errore) return 'ignoto';
    return this.remota ? 'aggiornata' : 'controllo';
  }

  async controlla(esplicito) {
    if (esplicito) { this._inCorso = true; this._disegna(); }
    try {
      const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!j || typeof j.versione !== 'string') throw new Error('risposta non valida');
      this.remota = { versione: j.versione, data: j.data || '' }; this.errore = null;
    } catch (e) { this.errore = navigator.onLine === false ? 'senza rete' : 'controllo non riuscito'; }
    this.ultimoControllo = Date.now();
    // Se è uscita una versione nuova si chiede al browser di scaricarla subito.
    if (this.reg && (this.nuova || esplicito)) { try { await this.reg.update(); } catch { /* si riproverà */ } this._attesa(); }
    this._inCorso = false;
    this._disegna();
  }

  async aggiorna() {
    this._richiesto = true;
    try { await this.primaDiRicaricare(); } catch { /* si aggiorna comunque */ }
    if (this.reg && this.reg.waiting) { this.reg.waiting.postMessage({ tipo: 'salta' }); setTimeout(() => location.reload(), 4000); return; }
    // Nessuna copia in attesa: si svuota la copia locale e si ricarica dalla rete.
    try { if (this.reg) await this.reg.update(); } catch { /* prosegue */ }
    if (this.reg && this.reg.waiting) { this.reg.waiting.postMessage({ tipo: 'salta' }); setTimeout(() => location.reload(), 4000); return; }
    try { for (const n of await caches.keys()) if (n.startsWith('velum-')) await caches.delete(n); } catch { /* prosegue */ }
    location.reload();
  }

  _disegna() {
    const s = this.stato, nuova = this.nuova;
    const e = this.etichetta;
    e.textContent = 'v' + VERSIONE;
    e.dataset.stato = s;
    e.title = s === 'nuova' ? `Versione in uso ${VERSIONE}. È disponibile ${nuova || 'una versione nuova'}.`
      : s === 'aggiornata' ? `Versione in uso ${VERSIONE}: è l'ultima pubblicata.`
      : s === 'ignoto' ? `Versione in uso ${VERSIONE}. Non riesco a controllare gli aggiornamenti (${this.errore}).`
      : `Versione in uso ${VERSIONE}.`;
    e.setAttribute('aria-label', e.title);

    if (s === 'nuova') {
      this.avviso.hidden = false;
      this.avviso.innerHTML = `<span>Nuova versione ${esc(nuova || '')} ${this.inAttesa ? 'pronta' : 'disponibile'}. Stai usando la ${esc(VERSIONE)}.</span><button type="button" data-a="aggiorna">Aggiorna ora</button>`;
    } else { this.avviso.hidden = true; this.avviso.innerHTML = ''; }

    const ora = this.ultimoControllo ? new Date(this.ultimoControllo).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '–';
    const testoStato = this._inCorso ? 'Controllo in corso…'
      : s === 'nuova' ? `È disponibile la versione ${esc(nuova || 'nuova')}${this.inAttesa ? ', già scaricata' : ''}.`
      : s === 'aggiornata' ? 'Stai usando l\'ultima versione pubblicata.'
      : s === 'ignoto' ? `Non riesco a controllare: ${esc(this.errore)}.` : 'Controllo non ancora eseguito.';
    this.dettagli.innerHTML = `<table>
        <tr><th>Versione in uso</th><td><strong>${esc(VERSIONE)}</strong> del ${esc(dataIt(DATA))}</td></tr>
        <tr><th>Ultima pubblicata</th><td>${this.remota ? `${esc(this.remota.versione)}${this.remota.data ? ' del ' + esc(dataIt(this.remota.data)) : ''}` : '–'}</td></tr>
        <tr><th>Stato</th><td class="stato-${s}">${testoStato}</td></tr>
        <tr><th>Ultimo controllo</th><td>${ora}${this.senzaSw ? ' · uso senza rete non attivo in questa pagina' : ''}</td></tr>
      </table>
      <div class="bottoni"><button type="button" data-a="controlla">Controlla ora</button>${s === 'nuova' ? '<button type="button" data-a="aggiorna" class="primario">Aggiorna ora</button>' : ''}</div>
      <h3>Novità</h3>
      <ul class="novita">${NOVITA.slice(0, 4).map(n => `<li><strong>${esc(n.v)}</strong> <span class="tenue">${esc(dataIt(n.data))}</span><ul>${n.voci.map(v => `<li>${esc(v)}</li>`).join('')}</ul></li>`).join('')}</ul>`;
  }
}
