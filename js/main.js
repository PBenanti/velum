import { Visore } from './viewer.js';
import { decodifica } from './decode.js';
import * as archivio from './files.js';
import { Guide } from './guide.js';

export const VERSIONE = '0.2.0';
const $ = id => document.getElementById(id);
const scena = $('scena'), tela = $('tela');

let visore, guide = null;
try {
  visore = new Visore(tela, aggiornaStato);
} catch (e) {
  mostraMessaggio('Questo browser non supporta WebGL2: Velum non può mostrare le immagini.', 0);
}

guide = new Guide($('guide'), $('pannello-guide'), () => (visore ? visore.riquadro() : null), t => mostraMessaggio(t, 1500));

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
    const file = await elenco[i].file();
    const dec = await decodifica(file);
    if (mia !== richiesta) {            // l'utente è già passato a un'altra foto
      dec.intera.close(); if (dec.anteprima !== dec.intera) dec.anteprima.close();
      return;
    }
    visore.imposta(dec);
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
  const p = $('pannello-guide'); p.hidden = !p.hidden;
  $('btn-guide').setAttribute('aria-pressed', String(!p.hidden));
  try { localStorage.setItem('velum.pannello', p.hidden ? '0' : '1'); } catch { /* facoltativo */ }
}
$('btn-guide').addEventListener('click', pannelloGuide);
try { if (localStorage.getItem('velum.pannello') === '0') pannelloGuide(); } catch { /* facoltativo */ }
$('btn-info').addEventListener('click', () => $('finestra-info').showModal());

document.addEventListener('keydown', e => {
  if (e.target.closest('dialog, textarea, select, input:not([type=checkbox]):not([type=range])')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); apriCartella(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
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
    case 'o': guide.ciclo(1); break;
    case 'O': guide.orienta(); break;
    case 'h': case 'H': guide.mostraNascondi(); break;
    case 'g': case 'G': pannelloGuide(); break;
    case 'd': case 'D': $('diagnostica').hidden = !$('diagnostica').hidden; aggiornaStato(); break;
    case '?': $('finestra-info').showModal(); break;
    default: return;
  }
  e.preventDefault();
});

tela.addEventListener('wheel', e => {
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
$('versione').textContent = VERSIONE;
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

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Utile per le prove automatiche.
window.velum = { get visore() { return visore; }, guide, carica, VERSIONE };
