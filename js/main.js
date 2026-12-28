import { Visore } from './viewer.js';
import { decodifica } from './decode.js';
import * as archivio from './files.js';
import { Guide } from './guide.js';
import { Editor } from './ritaglio.js';
import { Varianti } from './varianti.js';
import { Aggiornamenti } from './aggiornamenti.js';
import { Aula } from './aula.js';
import { VERSIONE } from './versione.js';

export { VERSIONE };
const $ = id => document.getElementById(id);
const scena = $('scena'), tela = $('tela');

let visore, guide = null, editor = null, varianti = null, aula = null;
try {
  visore = new Visore(tela, aggiornaStato);
} catch (e) {
  mostraMessaggio('Questo browser non supporta WebGL2: Velum non può mostrare le immagini.', 0);
}

if (visore) editor = new Editor({ visore, svg: $('ritaglio'), pannello: $('pannello-modifica'), alCambio: () => programmaSalvataggio(), avviso: (t, ms = 2000) => mostraMessaggio(t, ms) });
guide = new Guide({
  svg: $('guide'), maniglie: $('maniglie'), pannello: $('pannello-guide'),
  riquadro: () => (editor ? editor.riquadroGuide() : null),
  interattivo: () => !(editor && editor.attivo) && !(varianti && varianti.inConfronto) && !(aula && aula.penna),
  avviso: (t, ms = 1500) => mostraMessaggio(t, ms),
});
guide.alModifica = () => { if (editor && (haRicetta || editor.modificata || (varianti && varianti.lista.length > 1))) programmaSalvataggio(); if (aula) aula.invia(); };
if (editor) varianti = new Varianti({
  editor, guide, visore, pannello: $('pannello-varianti'), pannelloEsporta: $('pannello-esporta'), confronto: $('confronto'),
  alCambio: () => { programmaSalvataggio(); if (aula) aula.variantiCambiate(); }, avviso: (t, ms = 2500) => mostraMessaggio(t, ms),
  nomeSorgente: () => (elenco[indice] ? elenco[indice].nome : 'foto'),
});
if (editor) aula = new Aula({
  visore, editor, guide, varianti, pannello: $('pannello-aula'), svg: $('annotazioni'), scena,
  nomeFoto: () => (elenco[indice] ? elenco[indice].nome : ''), indice: () => (indice >= 0 ? indice + 1 : ''),
  avviso: (t, ms = 2500) => mostraMessaggio(t, ms), alCambio: () => programmaSalvataggio(),
});

let cartella = null;    // cartella aperta, se c'è
let haRicetta = false;  // la foto corrente ha già una ricetta salvata
let timerSalva = 0, daSalvare = null;

// ---------- Ricette ----------
function programmaSalvataggio() {
  if (!editor || !editor.pronta || indice < 0) return;
  const voce = elenco[indice];
  daSalvare = { cartella, nome: voce.nome, ricetta: varianti.ricetta() };
  clearTimeout(timerSalva);
  timerSalva = setTimeout(salvaOra, 400);
}
async function salvaOra() {
  clearTimeout(timerSalva);
  const s = daSalvare; daSalvare = null;
  if (!s) return;
  const dove = await archivio.salvaRicetta(s.cartella, s.nome, s.ricetta);
  haRicetta = true;
  if (editor && elenco[indice] && elenco[indice].nome === s.nome)
    editor.stato(dove === 'file' ? 'Modifiche salvate accanto alla foto.' : 'Modifiche salvate nel browser: apri la cartella con «Apri cartella» per salvarle accanto alle foto.');
}

let elenco = [];        // voci della cartella aperta
let indice = -1;
let richiesta = 0;      // per scartare le decodifiche superate da una più recente
let ricordata = null;

// ---------- Messaggi ----------
let timerMessaggio = 0;
function mostraMessaggio(testo, ms = 4000) {
  const m = $('messaggio');
  m.textContent = testo; m.hidden = false;
  clearTimeout(timerMessaggio);
  if (ms) timerMessaggio = setTimeout(() => { m.hidden = true; }, ms);
}

function aggiornaStato() {
  if (!visore) return;
  if (guide) guide.disegna();
  if (editor) editor.disegna();
  if (aula) { aula.disegna(); aula.invia(); }
  const c = visore.img;
  $('zoom').textContent = c ? Math.round(visore.zoom * 100) + '%' : '–';
  const d = $('diagnostica');
  if (!d.hidden) {
    const i = visore.diagnostica();
    d.textContent = i
      ? `immagine   ${i.dimensioni} (${i.megapixel} MP)\ntasselli   ${i.tasselli}\ntexture    ${i.textureMB} MB\ndecodifica ${i.interaMB} MB\nmax tex    ${i.maxTexture} px`
      : 'nessuna immagine';
  }
}

function aggiornaBarra() {
  const c = indice >= 0 && elenco[indice];
  $('nome-file').textContent = c ? c.nome : 'Nessuna foto';
  $('contatore').textContent = c ? `${indice + 1} di ${elenco.length}` : '';
  $('btn-prec').disabled = !(indice > 0);
  $('btn-succ').disabled = !(indice >= 0 && indice < elenco.length - 1);
  $('btn-adatta').disabled = $('btn-cento').disabled = !c;
  document.title = c ? `${c.nome} · Velum` : 'Velum';
}

// ---------- Apertura ----------
async function mostra(i) {
  if (!visore || i < 0 || i >= elenco.length) return;
  indice = i;
  aggiornaBarra();
  const mia = ++richiesta;
  const attesa = setTimeout(() => { if (mia === richiesta) $('attesa').hidden = false; }, 150);
  try {
    await salvaOra();                   // le modifiche della foto precedente non si perdono
    const file = await elenco[i].file();
    const [dec, ricetta] = await Promise.all([decodifica(file), archivio.leggiRicetta(cartella, elenco[i].nome)]);
    if (mia !== richiesta) {            // l'utente è già passato a un'altra foto
      dec.intera.close(); if (dec.anteprima !== dec.intera) dec.anteprima.close();
      return;
    }
    visore.imposta(dec);
    haRicetta = !!ricetta;
    if (varianti) {
      varianti.carica(ricetta, dec.w, dec.h);
      editor.stato(ricetta ? 'Foto con modifiche salvate.' : '');
      if (aula) aula.fotoCambiata();
    }
    $('benvenuto').hidden = true;
  } catch (e) {
    if (mia === richiesta) mostraMessaggio(`Non riesco ad aprire «${elenco[i].nome}»: formato non supportato o file danneggiato.`, 6000);
  } finally {
    clearTimeout(attesa);
    if (mia === richiesta) $('attesa').hidden = true;
  }
}

function carica(esito) {
  if (!esito) return;
  if (!esito.voci.length) {
    mostraMessaggio(esito.cartella ? `Nella cartella «${esito.nome}» non ci sono immagini che so aprire.` : 'Nessuna immagine tra i file scelti.');
    return;
  }
  elenco = esito.voci;
  cartella = esito.cartella || null;
  $('btn-riapri').hidden = true;
  mostra(0);
  scena.focus();
}

async function apriCartella() {
  if (!archivio.cartelleDisponibili) { $('input-file').click(); return; }
  try { carica(await archivio.apriCartella()); }
  catch (e) {
    if (e.name === 'AbortError') return;
    if (e.name === 'SecurityError') {     // per esempio dentro un riquadro incorporato
      mostraMessaggio('Qui il browser non lascia aprire cartelle: scegli i file.');
      $('input-file').click();
      return;
    }
    mostraMessaggio('Non sono riuscito ad aprire la cartella.');
  }
}

$('btn-cartella').addEventListener('click', apriCartella);
$('btn-file').addEventListener('click', () => $('input-file').click());
$('input-file').addEventListener('change', e => { carica(archivio.daFile(e.target.files)); e.target.value = ''; });
$('btn-riapri').addEventListener('click', async () => {
  try {
    const esito = await archivio.riapriCartella(ricordata);
    if (esito) carica(esito); else mostraMessaggio('Permesso non concesso: la cartella resta chiusa.');
  } catch { mostraMessaggio('La cartella non è più raggiungibile. Aprila di nuovo.'); $('btn-riapri').hidden = true; }
});

// ---------- Navigazione e zoom ----------
$('btn-prec').addEventListener('click', () => mostra(indice - 1));
$('btn-succ').addEventListener('click', () => mostra(indice + 1));
$('btn-adatta').addEventListener('click', () => visore.adatta());
$('btn-cento').addEventListener('click', () => visore.zoomA(1));
function pannelloGuide() {
  const p = $('pannello'); p.hidden = !p.hidden;
  $('btn-guide').setAttribute('aria-pressed', String(!p.hidden));
  try { localStorage.setItem('velum.pannello', p.hidden ? '0' : '1'); } catch { /* facoltativo */ }
}
$('btn-guide').addEventListener('click', pannelloGuide);

// Schede del pannello: Modifica (con le varianti), Guide, Esporta.
function scheda(nome) {
  for (const s of document.querySelectorAll('#pannello section[data-in]')) s.hidden = s.dataset.in !== nome;
  for (const b of document.querySelectorAll('#pannello .schede button')) b.setAttribute('aria-selected', String(b.dataset.scheda === nome));
  $('pannello').scrollTop = 0;
  try { localStorage.setItem('velum.scheda', nome); } catch { /* facoltativo */ }
}
document.querySelector('#pannello .schede').addEventListener('click', e => { const b = e.target.closest('button[data-scheda]'); if (b) scheda(b.dataset.scheda); });
try { const s = localStorage.getItem('velum.scheda'); if (['modifica', 'guide', 'aula', 'esporta'].includes(s)) scheda(s); } catch { /* facoltativo */ }
try { if (localStorage.getItem('velum.pannello') === '0') pannelloGuide(); } catch { /* facoltativo */ }
$('btn-info').addEventListener('click', () => $('finestra-info').showModal());

document.addEventListener('keydown', e => {
  if (e.target.closest('dialog, textarea, select, input:not([type=checkbox]):not([type=range])')) return;
  if (varianti && varianti.inConfronto && !['v', 'V', 'Enter', 'Escape', '?'].includes(e.key)) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); apriCartella(); return; }
  if ((e.ctrlKey || e.metaKey) && editor && ['z', 'y'].includes(e.key.toLowerCase())) {
    e.preventDefault();
    if (e.key.toLowerCase() === 'y' || e.shiftKey) editor.ripeti(); else editor.annulla();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (varianti && varianti.inConfronto && (e.key === 'Enter' || e.key === 'Escape')) { varianti.alternaConfronto(); e.preventDefault(); return; }
  if (editor && editor.attivo && (e.key === 'Enter' || e.key === 'Escape')) { editor.alterna(false); e.preventDefault(); return; }
  // Nel pannello frecce e barra spaziatrice servono ai comandi, non allo sfoglio.
  if (e.target.closest('.pannello') && /^(Arrow|Home|End| $)/.test(e.key)) return;
  switch (e.key) {
    case 'ArrowLeft': mostra(indice - 1); break;
    case 'ArrowRight': case ' ': mostra(indice + 1); break;
    case 'Home': mostra(0); break;
    case 'End': mostra(elenco.length - 1); break;
    case 'f': case 'F': visore && visore.adatta(); break;
    case '1': visore && visore.zoomA(1); break;
    case '+': case '=': visore && visore.zoomA(visore.zoom * 1.25); break;
    case '-': case '_': visore && visore.zoomA(visore.zoom / 1.25); break;
    case 'v': case 'V': varianti && varianti.alternaConfronto(); break;
    case 'p': case 'P': if (aula) { aula.apri(); scheda('aula'); } break;
    case 'b': case 'B': if (aula && aula.connessa) aula.blocca(); break;
    case 'n': case 'N': if (aula && aula.connessa) aula.schermoNero(); break;
    case 'a': case 'A': if (aula) { aula.alternaPenna(); scheda('aula'); } break;
    case 'c': case 'C': if (editor) { if (aula && aula.penna) aula.alternaPenna(false); editor.alterna(); if (editor.attivo) scheda('modifica'); } break;
    case 'x': case 'X': editor && editor.scambia(); break;
    case 'l': case 'L': if (editor) { editor.raddrizza(); scheda('modifica'); } break;
    case '[': editor && editor.ruota(-1); break;
    case ']': editor && editor.ruota(1); break;
    case 'o': guide.ciclo(1); scheda('guide'); break;
    case 'O': guide.orienta(); break;
    case 'h': case 'H': guide.mostraNascondi(); break;
    case 'g': case 'G': pannelloGuide(); break;
    case 'd': case 'D': $('diagnostica').hidden = !$('diagnostica').hidden; aggiornaStato(); break;
    case '?': $('finestra-info').showModal(); break;
    default: return;
  }
  e.preventDefault();
});

scena.addEventListener('wheel', e => {
  if (!visore || !visore.img) return;
  e.preventDefault();
  const r = tela.getBoundingClientRect();
  const passo = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  visore.zoomA(visore.zoom * Math.exp(-passo * 0.0015), e.clientX - r.left, e.clientY - r.top);
}, { passive: false });

let presa = null;
tela.addEventListener('pointerdown', e => {
  if (!visore || !visore.img || e.button !== 0) return;
  presa = { x: e.clientX, y: e.clientY };
  tela.setPointerCapture(e.pointerId); tela.classList.add('presa');
});
tela.addEventListener('pointermove', e => {
  if (!presa) return;
  visore.sposta(e.clientX - presa.x, e.clientY - presa.y);
  presa = { x: e.clientX, y: e.clientY };
});
const rilascia = () => { presa = null; tela.classList.remove('presa'); };
tela.addEventListener('pointerup', rilascia);
tela.addEventListener('pointercancel', rilascia);
tela.addEventListener('dblclick', e => {
  if (!visore || !visore.img) return;
  const r = tela.getBoundingClientRect();
  if (visore.adattata) visore.zoomA(1, e.clientX - r.left, e.clientY - r.top); else visore.adatta();
});

// ---------- Trascinamento di cartelle e file ----------
scena.addEventListener('dragover', e => { e.preventDefault(); scena.classList.add('trascina-sopra'); });
scena.addEventListener('dragleave', () => scena.classList.remove('trascina-sopra'));
scena.addEventListener('drop', async e => {
  e.preventDefault(); scena.classList.remove('trascina-sopra');
  try { carica(await archivio.daTrascinamento(e.dataTransfer)); }
  catch { mostraMessaggio('Non sono riuscito a leggere ciò che hai trascinato.'); }
});

// ---------- Avvio ----------
const aggiornamenti = new Aggiornamenti({ etichetta: $('btn-versione'), avviso: $('avviso-versione'), dettagli: $('dettagli-versione'), primaDiRicaricare: () => salvaOra() });
$('btn-versione').addEventListener('click', () => $('finestra-info').showModal());
if (!archivio.cartelleDisponibili) {
  $('avviso-browser').hidden = false;
  $('btn-cartella').textContent = 'Apri foto';
  $('btn-file').hidden = true;
}
archivio.cartellaRicordata().then(c => {
  if (!c) return;
  ricordata = c;
  const b = $('btn-riapri');
  b.textContent = `Riapri «${c.name}»`; b.hidden = false;
});
aggiornaBarra();


// Utile per le prove automatiche.
window.velum = { get visore() { return visore; }, guide, editor, varianti, aula, scheda, aggiornamenti, carica, archivio, salvaOra, VERSIONE };
window.addEventListener('pagehide', () => { salvaOra(); });
