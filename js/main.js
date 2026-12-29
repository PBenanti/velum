import { Visore } from './viewer.js';
import { decodifica } from './decode.js';
import * as archivio from './files.js';
import { Guide } from './guide.js';
import { Editor } from './ritaglio.js';
import { Varianti } from './varianti.js';
import { Aggiornamenti } from './aggiornamenti.js';
import { Aula } from './aula.js';
import { VISTE, vistaValida, FILTRI_SVG } from './aspetto.js';
import * as importate from './importate.js';
import { TIPI as TIPI_GUIDA } from './overlays.js';
import { AZIONI, FISSI, mappa as mappaTasti, assegna as assegnaTasto, pulisci as pulisciTasti, tastoDi, etichetta as etichettaTasto } from './tasti.js';
import { esportaLezione } from './lezione-pdf.js';
import { salvaUno } from './esporta.js';
import { disegnaVariante } from './resa.js';
import { Miniature } from './miniature.js';
import { Catalogo, filtriAttivi, COLORI } from './catalogo.js';
import { Griglia } from './griglia.js';
import { VERSIONE } from './versione.js';
import { icona, vestiIcone } from './icone.js';
vestiIcone();

export { VERSIONE };
const $ = id => document.getElementById(id);
const scena = $('scena'), tela = $('tela');

// Stato della sessione. Sta in cima perché i moduli qui sotto lo leggono già mentre si costruiscono.
let cartella = null;    // cartella aperta, se c'è
let tutte = [];         // tutte le foto della cartella aperta
let elenco = [];        // quelle mostrate: dopo i filtri, oppure la lezione in corso
let indice = -1;
let richiesta = 0;      // per scartare le decodifiche superate da una più recente
let ricordata = null;
let haRicetta = false;  // la foto corrente ha già una ricetta salvata
let timerSalva = 0, daSalvare = null;
let analisi = 'normale'; // vista di analisi: un modo di guardare la foto, non una modifica
let statoProiezione = '', chiaveLezione = '';   // ciò che è già disegnato in barra e nel pannello della lezione
let ultimoSalvataggio = '';   // 'dati' | 'file' | 'browser': dove è finita l'ultima modifica salvata
let fotoValida = false; // falso quando la foto scelta non si è aperta: sullo schermo non c'è nulla da modificare

let visore, guide = null, editor = null, varianti = null, aula = null, catalogo = null, griglia = null, miniature = null;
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
guide.alModifica = () => { if (editor && (haRicetta || editor.modificata || (varianti && varianti.lista.length > 1))) programmaSalvataggio(); if (aula) aula.invia(); aggiornaStato(); };
if (editor) varianti = new Varianti({
  editor, guide, visore, pannello: $('pannello-varianti'), pannelloEsporta: $('pannello-esporta'), confronto: $('confronto'),
  alCambio: () => { programmaSalvataggio(); if (aula) aula.variantiCambiate(); }, avviso: (t, ms = 2500) => mostraMessaggio(t, ms),
  nomeSorgente: () => (elenco[indice] ? elenco[indice].nome : 'foto'),
});
if (editor) aula = new Aula({
  visore, editor, guide, varianti, pannello: $('pannello-aula'), svg: $('annotazioni'), scena,
  nomeFoto: () => (elenco[indice] ? elenco[indice].nome : ''), indice: () => (indice >= 0 ? indice + 1 : ''),
  datiScatto: () => (catalogo && elenco[indice] ? catalogo.rigaScatto(elenco[indice]) : ''), analisi: () => analisi, anteprima: $('anteprima-studenti'), alStato: () => sincronizzaProiezione(),
  avviso: (t, ms = 2500) => mostraMessaggio(t, ms), alCambio: () => programmaSalvataggio(),
});

// ---------- Catalogo ----------
miniature = new Miniature({
  alInfo: (voce, info) => { if (catalogo) catalogo.ricorda(voce, info); },
  haRicetta: voce => !!(catalogo && catalogo.meta(voce).ricetta),
  ricetta: voce => archivio.leggiRicetta(voce.cartella || cartella, voce.nome, cartella ? { radice: cartella, percorso: voce.percorso } : null),
  alCambio: () => { if (griglia) griglia.aggiorna(); chiaveLezione = ''; aggiornaLezione(); },
});
catalogo = new Catalogo({
  pannello: $('pannello-catalogo'), pannelloSx: $('catalogo-sx'), archivio, avviso: (t, ms = 2500) => mostraMessaggio(t, ms),
  corrente: () => (griglia && griglia.aperta ? griglia.voceSel() : elenco[indice]) || null, voci: () => tutte,
  alFiltro: daLezione => { applicaFiltri(daLezione); if (daLezione && catalogo.inLezione) apriSezione('aula'); }, alMeta: () => { if (filtriAttivi(catalogo.filtri) && !catalogo.inLezione) applicaFiltri(); else griglia.aggiorna(); },
  riscansiona: () => riscansiona(), ricarica: () => ricaricaDati(), esportaPdf: (lezione, opzioni) => lezioneInPdf(lezione, opzioni), vaiA: percorso => { const i = elenco.findIndex(v => v.percorso === percorso); if (i >= 0) { griglia.chiudiGriglia(); mostra(i); } else mostraMessaggio('Questa foto non è tra quelle mostrate ora: azzera i filtri o rileggi la cartella.', 4000); },
});
catalogo.varianteAttiva = () => (varianti ? varianti.attiva : 0);
griglia = new Griglia({ griglia: $('griglia'), striscia: $('striscia'), miniature, catalogo, voci: () => elenco, indice: () => indice, apri: i => mostra(i) });


// ---------- Ricette ----------
function programmaSalvataggio() {
  if (!fotoValida) return;
  if (!editor || !editor.pronta || indice < 0) return;
  const voce = elenco[indice];
  daSalvare = { cartella: voce.cartella || cartella, nome: voce.nome, voce, dove: cartella ? { radice: cartella, percorso: voce.percorso } : null, ricetta: varianti.ricetta() };
  clearTimeout(timerSalva);
  timerSalva = setTimeout(salvaOra, 400);
}
const daRifare = new Map();      // foto -> timer della miniatura da rifare
// Legge misure, dati di scatto e voti XMP delle foto non ancora viste, così i filtri valgono per tutta la cartella.
function avviaIndice() {
  const mancanti = tutte.filter(v => { const c = catalogo.cache[v.percorso]; return !(c && c.rapporto && c.letto); });
  catalogo.indice = mancanti.length ? { fatti: 0, totale: mancanti.length } : null;
  if (!mancanti.length) { catalogo.costruisci(); return; }
  let ultimo = 0; catalogo.costruisci();
  miniature.indicizza(mancanti, (fatti, totale) => {
    if (!catalogo.indice) return;
    catalogo.indice.fatti = fatti;
    const ora = performance.now(); if (fatti < totale && ora - ultimo < 700) return;
    ultimo = ora; const el = document.querySelector('.indice-foto'); if (el && fatti < totale) el.textContent = el.textContent.replace(/\d+ di \d+/, `${fatti} di ${totale}`);
  }).then(finito => {
    if (!finito) return;
    catalogo.indice = null;
    if (filtriAttivi(catalogo.filtri) || catalogo.ordine !== 'nome') applicaFiltri(); else catalogo.costruisci();
  });
}
function sincronizzaGuide(annuncia) {
  return archivio.cartellaGuide(true).then(dir => (dir ? importate.sincronizza(dir) : null)).then(e => {
    if (!e) return;
    if (e.arrivati || e.tolti) { if (guide) { guide._costruisci(); guide.disegna(); } if (aula) aula.invia(); }
    if (annuncia && e.arrivati) mostraMessaggio(`${e.arrivati} ${e.arrivati === 1 ? 'guida importata ritrovata' : 'guide importate ritrovate'} nella cartella dei dati.`, 4000);
  }).catch(() => {});
}
async function salvaOra() {
  clearTimeout(timerSalva);
  const s = daSalvare; daSalvare = null;
  if (!s) return;
  const dove = await archivio.salvaRicetta(s.cartella, s.nome, s.ricetta, s.dove);
  haRicetta = true; ultimoSalvataggio = dove; aggiornaSalvataggio();
  if (catalogo && s.voce) { const prima = catalogo.meta(s.voce).ricetta; catalogo.imposta(s.voce, 'ricetta', true, true); if (!prima && griglia) griglia.aggiorna(); }
  // La miniatura segue le modifiche: la si rifà poco dopo l'ultimo salvataggio di quella foto.
  if (s.voce && miniature) { clearTimeout(daRifare.get(s.voce)); daRifare.set(s.voce, setTimeout(() => { daRifare.delete(s.voce); miniature.rifai(s.voce); }, 900)); }
  if (editor && elenco[indice] && elenco[indice].nome === s.nome)
    editor.stato(dove === 'dati' ? `Modifiche salvate nella cartella dei dati «${archivio.statoDati().nome}».` : dove === 'file' ? (archivio.statoDati().modo === 'irraggiungibile' ? 'Cartella dei dati non raggiungibile: modifiche salvate accanto alla foto.' : 'Modifiche salvate accanto alla foto.') : 'Modifiche salvate nel browser: apri la cartella con «Apri cartella» per salvarle accanto alle foto.');
}


importate.carica().then(() => { if (guide) { guide._costruisci(); guide.disegna(); } if (aula) aula.invia(); });

// ---------- Viste di analisi ----------
document.body.insertAdjacentHTML('beforeend', FILTRI_SVG);
function costruisciAnalisi() {
  const v = VISTE.find(x => x.id === analisi) || VISTE[0];
  $('pannello-analisi').innerHTML = `<h2>Vista di analisi</h2>
    <label class="campo"><span>Mostra</span><select id="scelta-analisi" aria-label="Vista di analisi">${VISTE.map(x => `<option value="${x.id}"${x.id === analisi ? ' selected' : ''}>${x.nome}</option>`).join('')}</select></label>
    <p class="tenue">${v.nota || 'La foto com\'è. Le viste di analisi (tasto I) non modificano nulla e arrivano anche in proiezione.'}</p>`;
}
// La vista di analisi si disegna su una tela sopra l'immagine, con la stessa resa usata in proiezione.
function applicaAnalisi() {
  const c = $('analisi'), img = visore && visore.img;
  const attiva = analisi !== 'normale' && !!img && fotoValida && editor && editor.pronta && !editor.attivo && !(varianti && varianti.inConfronto);
  c.hidden = !attiva;
  $('segno-analisi').hidden = analisi === 'normale';
  if (analisi !== 'normale') $('segno-analisi').textContent = 'Vista: ' + (VISTE.find(x => x.id === analisi) || {}).nome + (attiva || !img ? '' : ' (sospesa durante il ritaglio e il confronto)');
  if (!attiva) return;
  const dpr = window.devicePixelRatio || 1, W = Math.max(1, Math.round(scena.clientWidth * dpr)), H = Math.max(1, Math.round(scena.clientHeight * dpr));
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const ctx = c.getContext('2d'), r = editor.riquadroGuide();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
  if (!r) return;
  disegnaVariante(ctx, img.sorgenteAnteprima || img.intera, editor.esporta(), img.w, img.h, r.w * dpr, r.h * dpr, { dx: r.x * dpr, dy: r.y * dpr, vista: analisi });
}
function impostaAnalisi(id, annuncia) {
  analisi = vistaValida(id);
  costruisciAnalisi(); applicaAnalisi();
  if (aula) aula.invia();
  if (annuncia) mostraMessaggio('Vista: ' + VISTE.find(x => x.id === analisi).nome, 1500);
}
$('pannello-analisi').addEventListener('change', e => { if (e.target.id === 'scelta-analisi') impostaAnalisi(e.target.value); });
costruisciAnalisi();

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
  applicaAnalisi();
  if (guide) guide.disegna();
  if (editor) editor.disegna();
  if (aula) { aula.disegna(); aula.invia(); }
  const c = visore.img;
  $('zoom').textContent = c ? Math.round(visore.zoom * 100) + '%' : '–';
  if (guide) {
    const nomi = guide.elenco.map(g => guide.nomeDi(g)).filter(Boolean);
    $('stato-guide').hidden = !nomi.length || !guide.visibili; $('stato-guide').textContent = 'Guide: ' + nomi.join(', ');
    $('info-guide').textContent = nomi.length ? (nomi.length === 1 ? nomi[0] : nomi.length + ' attive') : '';
  }
  $('info-analisi').textContent = (VISTE.find(x => x.id === analisi) || {}).nome.toLowerCase();
  if (varianti) $('info-varianti').textContent = varianti.lista.length > 1 ? String(varianti.lista.length) : '';
  if (editor) { $('btn-annulla').disabled = !(editor.pronta && editor.passo > 0); $('btn-ripeti').disabled = !(editor.pronta && editor.passo < editor.storia.length - 1); }
  aggiornaLezione();
  const d = $('diagnostica');
  if (!d.hidden) {
    const i = visore.diagnostica();
    d.textContent = i
      ? `immagine   ${i.dimensioni} (${i.megapixel} MP)\ntasselli   ${i.tasselli}\ntexture    ${i.textureMB} MB\ndecodifica ${i.interaMB} MB\nmax tex    ${i.maxTexture} px`
      : 'nessuna immagine';
  }
}

function aggiornaBarra() {
  const c = indice >= 0 && elenco[indice], inCatalogo = griglia && griglia.aperta;
  if (inCatalogo) {
    $('nome-file').textContent = catalogo.inLezione && catalogo.lezioni[catalogo.lezione] ? catalogo.lezioni[catalogo.lezione].nome : (cartella ? cartella.name : 'Foto aperte');
    $('contatore').textContent = `${elenco.length}${elenco.length < tutte.length ? ` di ${tutte.length}` : ''} foto`;
  } else {
    $('nome-file').textContent = c ? c.nome : 'Nessuna foto';
    $('contatore').textContent = c ? `${indice + 1} di ${elenco.length}${elenco.length < tutte.length ? ` (su ${tutte.length})` : ''}` : '';
  }
  $('btn-prec').hidden = $('btn-succ').hidden = !!inCatalogo;
  $('btn-prec').disabled = !(indice > 0);
  $('btn-succ').disabled = !(indice >= 0 && indice < elenco.length - 1);
  $('btn-adatta').disabled = $('btn-cento').disabled = !c;
  $('btn-griglia').disabled = $('btn-striscia').disabled = !tutte.length;
  $('striscia').classList.toggle('vuota', !tutte.length);
  $('stato-catalogo').hidden = !inCatalogo;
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
    const voce = elenco[i];
    const [dec, ricetta] = await Promise.all([decodifica(file), archivio.leggiRicetta(voce.cartella || cartella, voce.nome, cartella ? { radice: cartella, percorso: voce.percorso } : null)]);
    if (mia !== richiesta) {            // l'utente è già passato a un'altra foto
      dec.intera.close(); if (dec.anteprima !== dec.intera) dec.anteprima.close();
      return;
    }
    visore.imposta(dec);
    fotoValida = true; $('non-apribile').hidden = true;
    mostraOrigine(dec.origine);
    if (dec.origine) catalogo.ricorda(voce, { origine: dec.origine, exif: dec.exif || null });
    haRicetta = !!ricetta;
    if (varianti) {
      varianti.carica(ricetta, dec.w, dec.h);
      // In una lezione ogni foto si apre con la variante scelta per quella lezione.
      const vl = catalogo.varianteDiLezione(voce);
      if (vl !== null && vl !== varianti.attiva && varianti.lista[vl]) varianti.seleziona(vl);
      editor.stato(ricetta ? 'Foto con modifiche salvate.' : '');
      if (aula) aula.fotoCambiata();
    }
    miniature.chiedi(voce);            // fa leggere anche i dati di scatto
    catalogo.costruisci(); griglia.segui();
    $('benvenuto').hidden = true;
  } catch (e) {
    if (mia === richiesta) {
      fotoValida = false; mostraOrigine(null);
      $('non-apribile').hidden = false; $('benvenuto').hidden = true;
      $('non-apribile').querySelector('p').textContent = e && e.senzaAnteprima ? 'Questo DNG non contiene un\'anteprima già sviluppata dalla fotocamera. Per vederlo serve lo sviluppo del dato grezzo, che Velum non fa ancora.' : 'Formato non supportato o file danneggiato.';
      $('non-apribile').querySelector('strong').textContent = elenco[i].nome;
    }
    if (mia === richiesta) mostraMessaggio(e && e.senzaAnteprima ? `«${elenco[i].nome}» non contiene un'anteprima già sviluppata: per questo file serve lo sviluppo del dato grezzo, non ancora disponibile.` : `Non riesco ad aprire «${elenco[i].nome}»: formato non supportato o file danneggiato.`, 7000);
  } finally {
    clearTimeout(attesa);
    if (mia === richiesta) $('attesa').hidden = true;
  }
}

// Per i DNG si dice sempre da dove viene ciò che si vede: l'anteprima della fotocamera, e quanto è grande rispetto al sensore.
function mostraOrigine(o) {
  const el = $('origine');
  if (!o || o.tipo !== 'dng' || !o.anteprima) { el.hidden = true; return; }
  const a = o.anteprima, s = o.sensore;
  el.hidden = false; el.classList.toggle('ridotta', !!o.ridotta);
  el.textContent = o.ridotta && s ? `DNG · anteprima ridotta ${a.w} × ${a.h} px (sensore ${s.w} × ${s.h})` : `DNG · anteprima ${a.w} × ${a.h} px`;
  el.title = o.ridotta ? 'Si vede l\'anteprima sviluppata dalla fotocamera, più piccola dell\'immagine del sensore: zoom al 100% ed esportazione si riferiscono all\'anteprima.' : 'Si vede l\'anteprima sviluppata dalla fotocamera, alla stessa risoluzione del sensore.';
}

function carica(esito) {
  if (!esito) return;
  if (!esito.voci.length) {
    mostraMessaggio(esito.cartella ? `Nella cartella «${esito.nome}» non ci sono immagini che so aprire.` : 'Nessuna immagine tra i file scelti.');
    return;
  }
  tutte = esito.voci;
  cartella = esito.cartella || null;
  $('btn-riapri').hidden = true;
  griglia.chiudiGriglia();
  miniature.cambiaRadice(cartella ? cartella.name : '');
  archivio.preparaCartellaDati(true).then(st => {
    if (st.modo === 'irraggiungibile') mostraMessaggio(`La cartella dei dati «${st.nome}» non è raggiungibile: per ora salvo accanto alle foto. Si ricollega dal Catalogo, sezione Archivio.`, 7000);
    return catalogo.apri(cartella);
  }).then(() => {
    elenco = catalogo.elenco(tutte); indice = -1;
    mostra(0);
    griglia.aggiorna();
    if (catalogo.ricostruito) mostraMessaggio('Voti e lezioni ritrovati nel file del catalogo dentro la cartella.', 4000);
    avviaIndice(); sincronizzaGuide(true);
  });
  scena.focus();
}

// Ricalcola l'elenco mostrato dopo un cambio di filtri, di ordine o di lezione.
function applicaFiltri(daLezione) {
  const prima = elenco[indice] || null;
  elenco = catalogo.elenco(tutte);
  const i = prima ? elenco.indexOf(prima) : -1;
  if (daLezione && elenco.length) { indice = -1; mostra(0); }
  else if (i >= 0) { indice = i; aggiornaBarra(); }
  else if (elenco.length) { indice = -1; mostra(0); }
  else { indice = -1; aggiornaBarra(); mostraMessaggio('Nessuna foto passa i filtri.', 3000); }
  catalogo.costruisci(); griglia.aggiorna(); griglia.segui();
}

// Dopo aver cambiato il posto in cui si salvano i dati: si rileggono catalogo e ricetta dal posto nuovo.
async function ricaricaDati() {
  if (!cartella) { catalogo.costruisci(); return; }
  await salvaOra();
  const percorso = elenco[indice] ? elenco[indice].percorso : null;
  await catalogo.apri(cartella);
  elenco = catalogo.elenco(tutte);
  const i = elenco.findIndex(v => v.percorso === percorso);
  indice = -1; if (elenco.length) await mostra(Math.max(0, i));
  griglia.aggiorna(); avviaIndice(); sincronizzaGuide(true);
}

// Esporta in PDF la lezione scelta: una pagina per foto, con la variante, le guide e le annotazioni della lezione.
let pdfInCorso = false;
async function lezioneInPdf(lezione, opzioni) {
  if (pdfInCorso || !lezione || !lezione.voci.length) return;
  pdfInCorso = true;
  try {
    await salvaOra();
    const esito = await esportaLezione({
      lezione, voci: tutte, opzioni,
      leggiRicetta: voce => archivio.leggiRicetta(voce.cartella || cartella, voce.nome, cartella ? { radice: cartella, percorso: voce.percorso } : null),
      rigaScatto: voce => catalogo.rigaScatto(voce),
      avanzamento: (i, n) => mostraMessaggio(`Preparo il PDF: foto ${i} di ${n}…`, 60000),
    });
    if (esito.pagine < 2) { mostraMessaggio('Nessuna foto della lezione è stata trovata nella cartella aperta.', 5000); return; }
    const nome = (lezione.nome || 'lezione').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) + '.pdf';
    const salvato = await salvaUno(esito.blob, nome, 'pdf');
    mostraMessaggio(salvato ? `PDF salvato: ${esito.pagine} pagine${esito.mancanti.length ? `. ${esito.mancanti.length} foto non trovate o non apribili sono state saltate` : ''}.` : 'Esportazione annullata.', 6000);
    return esito;
  } catch { mostraMessaggio('Non sono riuscito a preparare il PDF.', 5000); }
  finally { pdfInCorso = false; }
}

async function riscansiona() {
  if (!cartella) return;
  try {
    await salvaOra();
    const percorso = elenco[indice] ? elenco[indice].percorso : null, quante = tutte.length;
    const esito = await archivio.daCartella(cartella);
    tutte = esito.voci;
    const spostate = await catalogo.riconcilia(tutte);
    elenco = catalogo.elenco(tutte);
    const i = elenco.findIndex(v => v.percorso === percorso);
    if (i >= 0) { indice = i; aggiornaBarra(); } else if (elenco.length) { indice = -1; mostra(0); } else { indice = -1; aggiornaBarra(); }
    catalogo.costruisci(); griglia.aggiorna(); griglia.segui(); avviaIndice();
    mostraMessaggio(`Cartella riletta: ${tutte.length} foto (prima ${quante})${spostate.length ? `, ${spostate.length} ritrovate dopo uno spostamento` : ''}.`, 4500);
  } catch { mostraMessaggio('Non sono riuscito a rileggere la cartella.'); }
}

// Voti, etichette e bandiere da tastiera: valgono per la foto aperta o per quella scelta nella griglia.
function segna(campo, valore, testo) {
  const voce = griglia.aperta ? griglia.voceSel() : elenco[indice];
  if (!voce) return;
  catalogo.imposta(voce, campo, valore);
  mostraMessaggio(testo, 1200);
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
function alternaGriglia() { griglia.alternaGriglia(); }
function alternaStriscia() { griglia.alternaStriscia(); $('btn-striscia').setAttribute('aria-pressed', String(griglia.strisciaVisibile)); try { localStorage.setItem('velum.striscia', griglia.strisciaVisibile ? '1' : '0'); } catch { /* facoltativo */ } }
$('btn-griglia').addEventListener('click', () => { if (!griglia.aperta) alternaGriglia(); });
$('btn-studio').addEventListener('click', () => { if (griglia.aperta) alternaGriglia(); });
$('btn-striscia').addEventListener('click', alternaStriscia);
try { if (localStorage.getItem('velum.striscia') !== '0') alternaStriscia(); } catch { /* facoltativo */ }
function pannelloGuide() {
  const p = $('pannello'); p.hidden = !p.hidden;
  $('btn-guide').setAttribute('aria-pressed', String(!p.hidden));
  try { localStorage.setItem('velum.pannello', p.hidden ? '0' : '1'); } catch { /* facoltativo */ }
}
$('btn-guide').addEventListener('click', pannelloGuide);

// ---------- Ambienti: Catalogo (la griglia) e Studio (una foto alla volta) ----------
// L'ambiente segue la griglia: aperta vuol dire Catalogo. Così ogni modo di aprirla o chiuderla resta coerente.
function sincronizzaAmbiente() {
  const inCatalogo = griglia.aperta;
  document.body.dataset.ambiente = inCatalogo ? 'catalogo' : 'studio';
  $('btn-griglia').setAttribute('aria-checked', String(inCatalogo)); $('btn-studio').setAttribute('aria-checked', String(!inCatalogo));
  $('btn-griglia').tabIndex = inCatalogo ? 0 : -1; $('btn-studio').tabIndex = inCatalogo ? -1 : 0;
  $('colonna-catalogo').hidden = !inCatalogo; $('pannello-catalogo').hidden = !inCatalogo;
  aggiornaBarra(); catalogo.costruisci(); aggiornaLezione(); sincronizzaProiezione();
  if (visore) visore.ridisegna();
}
new MutationObserver(sincronizzaAmbiente).observe($('griglia'), { attributes: true, attributeFilter: ['hidden'] });

// Sezioni richiudibili dello Studio: si ricorda quali sono aperte.
const SEZIONI = [...document.querySelectorAll('#sezioni-studio details[data-sez]')];
try { const salvate = JSON.parse(localStorage.getItem('velum.sezioni') || 'null'); if (salvate) for (const d of SEZIONI) d.open = !!salvate[d.dataset.sez]; } catch { /* facoltativo */ }
for (const d of SEZIONI) d.addEventListener('toggle', () => { try { localStorage.setItem('velum.sezioni', JSON.stringify(Object.fromEntries(SEZIONI.map(x => [x.dataset.sez, x.open])))); } catch { /* facoltativo */ } aggiornaStato(); });
function apriSezione(nome) {
  if (griglia.aperta) alternaGriglia();
  if ($('pannello').hidden) pannelloGuide();
  const d = SEZIONI.find(x => x.dataset.sez === nome); if (!d) return;
  if (!d.open) d.open = true;
  d.scrollIntoView({ block: 'nearest' });
}
// Nome rimasto dal vecchio pannello a schede: porta all'ambiente o alla sezione corrispondente.
function scheda(nome) {
  if (nome === 'catalogo') { if (!griglia.aperta && tutte.length) alternaGriglia(); return; }
  apriSezione({ modifica: 'modifica', guide: 'guide', aula: 'aula', esporta: 'esporta', analisi: 'analisi', varianti: 'varianti' }[nome] || nome);
}
try { if (localStorage.getItem('velum.pannello') === '0') pannelloGuide(); } catch { /* facoltativo */ }

// ---------- Menu, tema, sfondo della scena ----------
function chiudiMenu() { $('menu').hidden = true; $('btn-menu').setAttribute('aria-expanded', 'false'); }
$('btn-menu').addEventListener('click', e => { e.stopPropagation(); const m = $('menu'); m.hidden = !m.hidden; $('btn-menu').setAttribute('aria-expanded', String(!m.hidden)); if (!m.hidden) m.querySelector('button').focus(); });
document.addEventListener('click', e => { if (!$('menu').hidden && !e.target.closest('#menu')) chiudiMenu(); });
$('menu').addEventListener('keydown', e => { if (e.key === 'Escape') { chiudiMenu(); $('btn-menu').focus(); e.stopPropagation(); } });
function impostaTema(tema) {
  const chiaro = tema === 'chiaro';
  if (chiaro) document.documentElement.dataset.tema = 'chiaro'; else delete document.documentElement.dataset.tema;
  const voceTema = $('menu').querySelector('[data-m=tema]');
  voceTema.querySelector('.voce').textContent = chiaro ? 'Tema scuro' : 'Tema chiaro'; voceTema.querySelector('.ico-tema').innerHTML = icona(chiaro ? 'luna' : 'sole', 16);
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = chiaro ? '#ffffff' : '#1b1b1b';
  try { localStorage.setItem('velum.tema', chiaro ? 'chiaro' : 'scuro'); } catch { /* facoltativo */ }
}
const SCENE = { nero: '#000000', scuro: '#202020', medio: '#777777', bianco: '#ffffff' };
function impostaScena(nome) {
  const hex = SCENE[nome] || SCENE.scuro, id = SCENE[nome] ? nome : 'scuro';
  $('scena').style.setProperty('--scena', hex);
  if (visore) { visore.sfondo = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255); visore.ridisegna(); }
  for (const b of document.querySelectorAll('#scelta-scena [data-scena]')) b.setAttribute('aria-pressed', String(b.dataset.scena === id));
  try { localStorage.setItem('velum.scena', id); } catch { /* facoltativo */ }
}
$('scelta-scena').addEventListener('click', e => { const b = e.target.closest('[data-scena]'); if (b) impostaScena(b.dataset.scena); });
// ---------- Configurazione iniziale: dove stanno i dati ----------
// Al primo avvio la schermata iniziale chiede dove tenere catalogo, modifiche, lezioni e guide importate.
// La scelta consigliata è una cartella a parte dentro OneDrive o Google Drive sincronizzati sul computer.
const escH = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const setupFatto = () => { try { return localStorage.getItem('velum.setup') === '1'; } catch { return true; } };
function segnaSetup() { try { localStorage.setItem('velum.setup', '1'); } catch { /* facoltativo */ } aggiornaSetupAvvio(); }
function aggiornaSetupAvvio() {
  const el = $('setup-avvio'); if (!el) return;
  if (!archivio.cartelleDisponibili) { el.hidden = true; return; }
  const st = archivio.statoDati();
  el.hidden = false;
  if (st.modo === 'irraggiungibile') el.innerHTML = `<p><b class="ambra-testo">La cartella dei dati «${escH(st.nome)}» va ricollegata.</b> Il browser chiede di confermare il permesso, oppure il disco o la sincronizzazione non sono attivi.</p><div class="bottoni"><button type="button" class="primario" data-setup="ricollega">Ricollega</button><button type="button" data-setup="apri">Cambia…</button></div>`;
  else if (st.modo === 'cartella') el.innerHTML = `<p>Dati nella cartella <b>«${escH(st.nome)}»</b>: catalogo, modifiche, lezioni e guide importate.</p><div class="bottoni"><button type="button" data-setup="apri">Cambia…</button></div>`;
  else if (!setupFatto()) el.innerHTML = `<h2>Prima di cominciare: dove tengo i tuoi dati?</h2>
    <p>Voti, lezioni, modifiche e guide importate possono stare in una cartella a parte. Se la scegli dentro OneDrive o Google Drive, li ritrovi su ogni computer e puoi condividerli.</p>
    <div class="bottoni"><button type="button" class="primario" data-setup="scegli">Scegli la cartella dei dati…</button><button type="button" data-setup="accanto">Tienili accanto alle foto</button></div>
    <p class="tenue">Si può cambiare in ogni momento dal menu ≡, «Cartella dei dati».</p>`;
  else el.innerHTML = `<p>Dati salvati accanto alle foto.</p><div class="bottoni"><button type="button" data-setup="apri">Scegli una cartella dei dati…</button></div>`;
}
// Passo di conferma: che cosa c'è nella cartella scelta e che cosa succederà.
let setupScelta = null;
function disegnaSetup(esame) {
  const st = archivio.statoDati(), corpo = $('corpo-setup');
  if (esame) {
    const n = esame.librerie.length;
    corpo.innerHTML = `<p>Hai scelto la cartella <b>«${escH(esame.nome)}»</b>.</p>
      ${!esame.scrivibile ? '<p class="avviso-setup"><b>In questa cartella non riesco a scrivere.</b> Scegline un\'altra, oppure controlla i permessi della condivisione: serve poter modificare, non solo leggere.</p>'
        : n || esame.guide ? `<p class="trovati"><b>Ci sono già dati di Velum:</b> ${n ? `${n} ${n === 1 ? 'catalogo' : 'cataloghi'} (${esame.librerie.slice(0, 6).map(x => '«' + escH(x) + '»').join(', ')}${n > 6 ? '…' : ''})` : ''}${n && esame.guide ? ' e ' : ''}${esame.guide ? `${esame.guide} ${esame.guide === 1 ? 'guida importata' : 'guide importate'}` : ''}. Li userò così come sono.</p>`
        : `<p>La cartella non contiene ancora dati di Velum: comincerò da qui.${esame.altro ? ' Contiene altri file: non li tocco, ma una cartella dedicata, per esempio «Velum», tiene le cose in ordine.' : ''}</p>`}
      <p class="tenue">Per ogni cartella di foto creo qui una sottocartella con lo stesso nome; le foto non vengono copiate e gli originali non vengono mai modificati.</p>
      <div class="bottoni"><button type="button" class="primario" data-setup="conferma"${esame.scrivibile ? '' : ' disabled'}>Usa questa cartella</button><button type="button" data-setup="scegli">Scegline un'altra…</button></div>`;
    return;
  }
  corpo.innerHTML = `<p>${st.modo === 'cartella' ? `Ora i dati stanno nella cartella <b>«${escH(st.nome)}»</b>.` : st.modo === 'irraggiungibile' ? `La cartella dei dati <b>«${escH(st.nome)}»</b> non è raggiungibile: per ora salvo accanto alle foto.` : 'Ora i dati stanno <b>accanto alle foto</b>: un file per ogni foto modificata e il catalogo nella cartella.'}</p>
    <p>La cartella dei dati raccoglie in un posto solo catalogo, voti, lezioni, modifiche e guide importate.</p>
    <ul class="punti-setup">
      <li><b>OneDrive o Google Drive.</b> Scegli una cartella dentro quella che il loro programma sincronizza sul computer, per esempio «OneDrive › Velum». La copia nel cloud la fa quel programma.</li>
      <li><b>Altri computer.</b> Su ognuno si sceglie la stessa cartella, una volta. Le foto devono esserci anche lì, in una cartella con lo stesso nome.</li>
      <li><b>Cartella condivisa.</b> Chi ha accesso in modifica vede e cambia gli stessi dati. Conviene non lavorare in due sulle stesse foto nello stesso momento: di ogni file resta l'ultimo salvataggio.</li>
    </ul>
    <div class="bottoni colonna-bottoni">
      ${st.modo === 'irraggiungibile' ? '<button type="button" class="primario" data-setup="ricollega">Ricollega la cartella</button>' : ''}
      <button type="button" class="${st.modo === 'irraggiungibile' ? '' : 'primario'}" data-setup="scegli">${st.modo === 'accanto' ? 'Scegli la cartella dei dati…' : 'Cambia cartella…'}</button>
      ${st.modo !== 'accanto' ? '<button type="button" data-setup="accanto">Torna a salvare accanto alle foto</button>' : ''}
    </div>`;
}
function apriSetup() { setupScelta = null; disegnaSetup(null); const d = $('finestra-setup'); if (!d.open) d.showModal(); }
// Esamina la cartella indicata e mostra il passo di conferma (usata anche dalle prove automatiche).
async function setupConCartella(h) {
  setupScelta = h; disegnaSetup(await archivio.esaminaCartellaDati(h));
  const d = $('finestra-setup'); if (!d.open) d.showModal();
}
async function azioneSetup(az) {
  try {
    if (az === 'apri') apriSetup();
    else if (az === 'scegli') await setupConCartella(await window.showDirectoryPicker({ id: 'velum-dati', mode: 'readwrite' }));
    else if (az === 'conferma' && setupScelta) { const h = setupScelta; setupScelta = null; $('finestra-setup').close(); await catalogo._cambiaArchivio('scegli-dati', h); segnaSetup(); sincronizzaGuide(true); }
    else if (az === 'accanto') { if ($('finestra-setup').open) $('finestra-setup').close(); if (archivio.statoDati().modo !== 'accanto') await catalogo._cambiaArchivio('accanto-foto'); segnaSetup(); }
    else if (az === 'ricollega') { if ($('finestra-setup').open) $('finestra-setup').close(); await catalogo._cambiaArchivio('ricollega-dati'); aggiornaSetupAvvio(); sincronizzaGuide(true); }
  } catch (e) { if (!e || e.name !== 'AbortError') mostraMessaggio('Non sono riuscito a usare quella cartella.', 5000); }
  aggiornaSetupAvvio();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-setup]'); if (b) azioneSetup(b.dataset.setup); });

// Scelte tra alternative (Catalogo o Studio; In diretta, Bloccata o Nero): con il fuoco su una, le frecce passano alla vicina.
document.addEventListener('keydown', e => {
  const r = e.target && e.target.closest ? e.target.closest('[role=radio]') : null;
  if (!r || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  const tutti = [...r.parentElement.querySelectorAll('[role=radio]:not(:disabled)')], i = tutti.indexOf(r);
  const gruppo = r.parentElement, verso = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1, altro = tutti[(i + verso + tutti.length) % tutti.length];
  e.preventDefault(); e.stopPropagation();
  if (!altro || altro === r) return;
  const chi = altro.id || altro.dataset.p; altro.click();
  requestAnimationFrame(() => { const el = altro.isConnected ? altro : (gruppo.isConnected ? gruppo : $('proiezione')).querySelector(`[data-p="${chi}"]`); if (el) el.focus(); });
}, true);

// Comandi che compaiono in più punti (menu, schermata di benvenuto).
document.addEventListener('click', e => {
  const b = e.target.closest('[data-m]'); if (!b) return;
  const az = b.dataset.m; chiudiMenu();
  if (az === 'cartella') apriCartella();
  else if (az === 'file') $('input-file').click();
  else if (az === 'riapri') $('btn-riapri').click();
  else if (az === 'tema') impostaTema(document.documentElement.dataset.tema === 'chiaro' ? 'scuro' : 'chiaro');
  else if (az === 'manuale') apriManuale();
  else if (az === 'guida') apriGuida();
  else if (az === 'setup') apriSetup();
});
try { impostaTema(localStorage.getItem('velum.tema') || 'scuro'); impostaScena(localStorage.getItem('velum.scena') || 'scuro'); } catch { impostaTema('scuro'); impostaScena('scuro'); }

// ---------- Proiezione: comando sempre in alto, cornice ambra quando è bloccata, strumenti di lavagna ----------
function sincronizzaProiezione() {
  if (!aula || !griglia) return;
  const connessa = !!aula.connessa, stato = !connessa ? 'spenta' : aula.nero ? 'nero' : aula.bloccata ? 'bloccata' : 'diretta';
  const chiave = stato + '|' + (aula.canale ? 1 : 0);
  if (chiave !== statoProiezione) {
    statoProiezione = chiave;
    $('proiezione').innerHTML = !connessa
      ? `<button type="button" data-p="apri" title="Apre la finestra da portare sul secondo schermo (P)"${aula.canale ? '' : ' disabled'}>${icona('proiezione')}Apri la proiezione</button>`
      : `<div class="segmenti" role="radiogroup" aria-label="Proiezione sul secondo schermo">
          ${[['diretta', 'In diretta', 'Gli studenti vedono ciò che fai'], ['bloccata', 'Bloccata', 'Gli studenti restano sull\'ultima immagine (B)'], ['nero', 'Nero', 'Schermo nero (N)']].map(([k, t, d]) => `<button type="button" role="radio" class="${k}" data-p="${k}" aria-checked="${stato === k}" tabindex="${stato === k ? 0 : -1}" title="${d}">${icona(k)}${t}</button>`).join('')}
        </div><span class="divisore" aria-hidden="true"></span><button type="button" class="nudo" data-p="chiudi" title="Chiude la finestra di proiezione">${icona('chiudi', 16)}Chiudi</button>`;
  }
  const fermo = connessa && aula.bloccata && !aula.nero;
  $('cornice-blocco').hidden = !fermo || griglia.aperta;
  $('stato-blocco').hidden = !(connessa && (aula.bloccata || aula.nero));
  $('stato-blocco').textContent = aula.nero ? 'Schermo nero: gli studenti non vedono nulla' : `Proiezione bloccata${aula.bloccataSu ? ' su ' + aula.bloccataSu : ''}`;
  $('lavagna').hidden = !connessa || griglia.aperta || (editor && editor.attivo);
  $('lavagna').querySelector('[data-l=puntatore]').setAttribute('aria-pressed', String(!!aula.opz.puntatore));
  $('lavagna').querySelector('[data-l=penna]').setAttribute('aria-pressed', String(!!aula.penna));
  $('info-aula').textContent = { spenta: '', diretta: 'in diretta', bloccata: 'bloccata', nero: 'schermo nero' }[stato];
}
$('proiezione').addEventListener('click', e => {
  const b = e.target.closest('[data-p]'); if (!b || !aula) return;
  const az = b.dataset.p;
  if (az === 'apri') aula.apri();
  else if (az === 'chiudi') aula.chiudi();
  else if (az === 'diretta') { if (aula.nero) aula.schermoNero(false); if (aula.bloccata) aula.blocca(false); }
  else if (az === 'bloccata') { if (aula.nero) aula.schermoNero(false); if (!aula.bloccata) aula.blocca(true); }
  else if (az === 'nero') aula.schermoNero(!aula.nero);
});
$('lavagna').addEventListener('click', e => {
  const b = e.target.closest('[data-l]'); if (!b || !aula) return;
  if (b.dataset.l === 'puntatore') aula._opzione('puntatore', !aula.opz.puntatore, true);
  else if (b.dataset.l === 'penna') aula.alternaPenna();
  else if (b.dataset.l === 'cancella') aula.cancellaTratti();
});

// ---------- Lezione nello Studio: sequenza nel pannello, comandi sotto la foto ----------
function aggiornaLezione() {
  if (!catalogo || !griglia) return;
  const lez = catalogo.inLezione ? catalogo.lezioni[catalogo.lezione] : null, inStudio = !griglia.aperta;
  $('barra-lezione').hidden = !(lez && inStudio && elenco.length);
  if (lez && inStudio) {
    const g = guide && guide.guidaCorrente, r = editor ? editor.riquadroGuide() : null;
    let passo = '', st = null;
    if (g && r) { const e = st = guide.statoPassi(); if (e) passo = e.tutta ? `${e.nome}: guida intera` : e.mostrati === 0 ? `${e.nome}: pronta a cominciare` : `Passo ${e.mostrati} di ${e.totale} · ${e.passo}`; }
    $('passo-lezione').textContent = passo || 'Nessuna costruzione';
    const bz = k => $('barra-lezione').querySelector(`[data-z=${k}]`);
    bz('passo-indietro').disabled = !st || (!st.tutta && st.mostrati <= 0); bz('passo-avanti').disabled = !st || st.tutta; bz('passo-tutta').disabled = !st || st.tutta;
    $('barra-lezione').querySelector('[data-z=prec]').disabled = !(indice > 0);
    $('barra-lezione').querySelector('[data-z=succ]').disabled = !(indice < elenco.length - 1);
  }
  const scelta = catalogo.lezioni[catalogo.lezione] || null, voce = elenco[indice];
  const chiave = lez ? lez.nome + '|' + elenco.map(v => v.percorso).join('|') + '|' + indice : 'nessuna|' + catalogo.lezioni.length + '|' + (scelta ? scelta.nome + scelta.voci.length + (voce && scelta.voci.some(x => x.percorso === voce.percorso)) : '');
  if (chiave === chiaveLezione) return;
  chiaveLezione = chiave;
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  $('pannello-lezione').innerHTML = lez
    ? `<h3 style="margin-top:0">${esc(lez.nome)}</h3><ol class="sequenza">${elenco.map((v, i) => `<li><button type="button" data-seq="${i}" aria-current="${i === indice}" title="${esc(v.percorso)}"><span class="n numeri">${i + 1}</span><img data-min="${i}" alt="" loading="lazy"><span class="nome">${esc(v.nome)}</span></button></li>`).join('')}</ol>
       <div class="bottoni"><button type="button" data-seq="esci">${icona('esci')}Esci dalla lezione</button></div>`
    : scelta
      ? `<p class="tenue" style="margin:0 0 8px">Lezione scelta: <b>${esc(scelta.nome)}</b>, ${scelta.voci.length} foto. Le altre si scelgono nel Catalogo.</p>
         <div class="bottoni colonna-bottoni" style="margin-bottom:10px"><button type="button" data-seq="aggiungi"${voce && !scelta.voci.some(x => x.percorso === voce.percorso) ? '' : ' disabled'} title="Aggiunge alla lezione la foto che stai guardando, con la variante e le guide di adesso">${icona('lezione-aggiungi')}Aggiungi questa foto</button><button type="button" data-seq="avvia"${scelta.voci.length ? '' : ' disabled'}>${icona('avvia')}Avvia la lezione</button></div>`
      : `<p class="tenue" style="margin:0 0 10px">Le lezioni si preparano nel Catalogo: una sequenza ordinata di foto, ciascuna con la sua variante.</p>`;
  if (lez) elenco.forEach((v, i) => miniature.chiedi(v).then(u => { const im = $('pannello-lezione').querySelector(`img[data-min="${i}"]`); if (im && u) im.src = u; }));
}
$('pannello-lezione').addEventListener('click', e => {
  const b = e.target.closest('[data-seq]'); if (!b) return;
  if (b.dataset.seq === 'aggiungi' || b.dataset.seq === 'avvia') { const c = document.querySelector(`.zona-catalogo button[data-a=${b.dataset.seq}]`); if (c) c.click(); aggiornaLezione(); }
  else if (b.dataset.seq === 'esci') { catalogo.inLezione = false; catalogo.costruisci(); applicaFiltri(true); } else mostra(+b.dataset.seq);
});
$('barra-lezione').addEventListener('click', e => {
  const b = e.target.closest('[data-z]'); if (!b) return;
  ({ prec: () => mostra(indice - 1), succ: () => mostra(indice + 1), 'passo-indietro': () => guide.passo(-1), 'passo-avanti': () => guide.passo(1), 'passo-tutta': () => guide.passo(0) })[b.dataset.z]();
  scena.focus();
});
function aggiornaSalvataggio() {
  const el = $('stato-salvataggio'), st = archivio.statoDati();
  el.className = 'stato-salvataggio';
  if (st.modo === 'irraggiungibile') { el.classList.add('problema'); el.textContent = `Cartella dei dati «${st.nome}» non raggiungibile`; return; }
  if (!ultimoSalvataggio) { el.textContent = st.modo === 'cartella' ? `Dati in «${st.nome}»` : ''; return; }
  el.classList.add(ultimoSalvataggio === 'browser' ? 'problema' : 'salvato');
  el.textContent = ultimoSalvataggio === 'dati' ? `Salvato in «${st.nome}»` : ultimoSalvataggio === 'file' ? 'Salvato accanto alla foto' : 'Salvato solo nel browser';
}
$('btn-annulla').addEventListener('click', () => editor && editor.annulla());
$('btn-ripeti').addEventListener('click', () => editor && editor.ripeti());

$('btn-info').addEventListener('click', () => { chiudiMenu(); $('finestra-info').showModal(); });

// ---------- Tasti ----------
// Ogni azione ha un tasto, che si può cambiare dalla finestra delle informazioni; la scelta resta in questo browser.
let tastiPersonali = {};
try { tastiPersonali = pulisciTasti(JSON.parse(localStorage.getItem('velum.tasti') || '{}')); } catch { tastiPersonali = {}; }
let tasti = mappaTasti(tastiPersonali);
const ESEGUI = {
  adatta: () => visore && visore.adatta(),
  cento: () => visore && visore.zoomA(1),
  pannello: () => pannelloGuide(),
  diagnostica: () => { $('diagnostica').hidden = !$('diagnostica').hidden; aggiornaStato(); },
  griglia: () => { if (tutte.length) alternaGriglia(); },
  striscia: () => { if (tutte.length) alternaStriscia(); },
  scelta: () => segna('bandiera', 1, 'Scelta'),
  scartata: () => segna('bandiera', -1, 'Scartata'),
  'senza-bandiera': () => segna('bandiera', 0, 'Nessuna bandiera'),
  guida: e => { if (e.shiftKey) guide.orienta(); else { guide.ciclo(1); scheda('guide'); } },
  nascondi: () => guide.mostraNascondi(),
  'passo-indietro': () => guide.passo(-1),
  'passo-avanti': () => guide.passo(1),
  analisi: e => { const k = VISTE.findIndex(x => x.id === analisi); impostaAnalisi(VISTE[(k + (e.shiftKey ? VISTE.length - 1 : 1)) % VISTE.length].id, true); },
  ritaglio: () => { if (editor) { if (aula && aula.penna) aula.alternaPenna(false); editor.alterna(); if (editor.attivo) scheda('modifica'); } },
  scambia: () => editor && editor.scambia(),
  raddrizza: () => { if (editor) { editor.raddrizza(); scheda('modifica'); } },
  'ruota-sx': () => editor && editor.ruota(-1),
  'ruota-dx': () => editor && editor.ruota(1),
  confronto: () => varianti && varianti.alternaConfronto(),
  proiezione: () => { if (aula) { aula.apri(); scheda('aula'); } },
  blocca: () => { if (aula && aula.connessa) aula.blocca(); },
  nero: () => { if (aula && aula.connessa) aula.schermoNero(); },
  penna: () => { if (aula) { aula.alternaPenna(); scheda('aula'); } },
};
const IN_GRIGLIA = new Set(['griglia', 'striscia', 'scelta', 'scartata', 'senza-bandiera', 'pannello']);
function apriManuale() { window.open('manuale.html', 'velum-manuale'); }
// La guida alla composizione sta in una finestra sua, da tenere accanto all'app o da portare sul proiettore.
function apriGuida() { window.open('guida.html', 'velum-guida', 'width=1180,height=920'); }

document.addEventListener('keydown', e => {
  if (e.key === 'F1') { e.preventDefault(); apriManuale(); return; }
  if (e.key === 'F2') { e.preventDefault(); apriGuida(); return; }
  if (!e.target || !e.target.closest) return;
  if (e.target.closest('dialog, textarea, select, input:not([type=checkbox]):not([type=range])')) return;
  // AltGr (tastiere italiane: parentesi quadre) arriva come Ctrl+Alt: non va scambiato per una combinazione.
  const altGr = e.getModifierState && e.getModifierState('AltGraph');
  const azione = e.key.length === 1 ? tasti.get(e.key.toLowerCase()) : undefined;
  if (varianti && varianti.inConfronto && azione !== 'confronto' && !['Enter', 'Escape', '?'].includes(e.key)) return;
  if (!altGr && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); apriCartella(); return; }
  if (!altGr && (e.ctrlKey || e.metaKey) && editor && ['z', 'y'].includes(e.key.toLowerCase())) {
    e.preventDefault();
    if (e.key.toLowerCase() === 'y' || e.shiftKey) editor.ripeti(); else editor.annulla();
    return;
  }
  if (!altGr && (e.ctrlKey || e.metaKey || e.altKey)) return;
  if (varianti && varianti.inConfronto && (e.key === 'Enter' || e.key === 'Escape')) { varianti.alternaConfronto(); e.preventDefault(); return; }
  if (editor && editor.attivo && (e.key === 'Enter' || e.key === 'Escape')) { editor.alterna(false); e.preventDefault(); return; }
  // Nella griglia frecce, Invio ed Esc muovono la selezione.
  if (griglia.aperta && !e.target.closest('.pannello') && griglia.tasto(e)) { e.preventDefault(); return; }
  if (griglia.aperta && !/^[0-9?]$/.test(e.key) && !IN_GRIGLIA.has(azione)) return;
  // Nel pannello frecce e barra spaziatrice servono ai comandi, non allo sfoglio.
  if (e.target.closest('.pannello') && /^(Arrow|Home|End| $)/.test(e.key)) return;
  switch (e.key) {
    case 'ArrowLeft': mostra(indice - 1); break;
    case 'ArrowRight': case ' ': mostra(indice + 1); break;
    case 'Home': mostra(0); break;
    case 'End': mostra(elenco.length - 1); break;
    case '0': case '1': case '2': case '3': case '4': case '5': segna('voto', +e.key, +e.key ? '★'.repeat(+e.key) : 'Nessun voto'); break;
    case '6': case '7': case '8': case '9': { const k = Object.keys(COLORI)[+e.key - 6]; segna('colore', k, 'Etichetta ' + k); break; }
    case '+': case '=': visore && visore.zoomA(visore.zoom * 1.25); break;
    case '-': case '_': visore && visore.zoomA(visore.zoom / 1.25); break;
    case '?': $('finestra-info').showModal(); break;
    default:
      if (!azione || !ESEGUI[azione]) return;
      ESEGUI[azione](e);
  }
  e.preventDefault();
});

// Tabella delle scorciatoie nella finestra delle informazioni: i tasti delle azioni si cambiano con un clic.
let inAscolto = null;
function costruisciTasti(nota = '') {
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let h = '<table class="tasti">', gruppo = '';
  for (const a of AZIONI) {
    if (a.gruppo !== gruppo) { gruppo = a.gruppo; h += `<tr class="gruppo"><td colspan="2">${esc(gruppo)}</td></tr>`; }
    const t = tastoDi(tastiPersonali, a.id), cambiato = a.id in tastiPersonali;
    h += `<tr><th><button type="button" class="tasto${cambiato ? ' cambiato' : ''}${inAscolto === a.id ? ' ascolta' : ''}" data-tasto="${a.id}" title="Clic per cambiare il tasto" aria-label="${esc(a.nome)}: tasto ${esc(etichettaTasto(t))}. Clic per cambiarlo">${inAscolto === a.id ? 'premi…' : esc(etichettaTasto(t))}</button></th><td>${esc(a.nome)}</td></tr>`;
  }
  h += '<tr class="gruppo"><td colspan="2">Tasti fissi</td></tr>' + FISSI.map(([t, n]) => `<tr><th>${esc(t)}</th><td>${esc(n)}</td></tr>`).join('') + '</table>';
  h += `<p class="tenue nota-tasti" role="status">${esc(nota || 'Per cambiare un tasto: clic sul tasto, poi premi quello nuovo (Esc annulla, Canc lo toglie).')}</p>
    <div class="bottoni"><button type="button" data-a="tasti-predefiniti"${Object.keys(tastiPersonali).length ? '' : ' disabled'}>Ripristina i tasti predefiniti</button><button type="button" data-a="manuale">Apri il manuale (F1)</button></div>`;
  $('tabella-tasti').innerHTML = h;
}
function salvaTasti(nota) {
  tasti = mappaTasti(tastiPersonali);
  try { localStorage.setItem('velum.tasti', JSON.stringify(tastiPersonali)); } catch { /* facoltativo */ }
  costruisciTasti(nota);
}
$('tabella-tasti').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tasto) { inAscolto = inAscolto === b.dataset.tasto ? null : b.dataset.tasto; costruisciTasti(inAscolto ? 'Premi il nuovo tasto.' : ''); const n = $('tabella-tasti').querySelector('.ascolta'); if (n) n.focus(); }
  else if (b.dataset.a === 'tasti-predefiniti') { tastiPersonali = {}; inAscolto = null; salvaTasti('Tasti predefiniti ripristinati.'); }
  else if (b.dataset.a === 'manuale') apriManuale();
});
$('finestra-info').addEventListener('keydown', e => {
  if (!inAscolto) return;
  if (['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'Tab'].includes(e.key)) return;
  e.preventDefault(); e.stopPropagation();
  const id = inAscolto; inAscolto = null;
  if (e.key === 'Escape') { costruisciTasti(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { tastiPersonali = { ...tastiPersonali, [id]: '' }; salvaTasti('Tasto tolto: l\'azione resta disponibile dai pulsanti.'); return; }
  const r = assegnaTasto(tastiPersonali, id, e.key);
  if (r.errore) { costruisciTasti(r.errore); return; }
  tastiPersonali = r.personali; salvaTasti('Tasto cambiato.');
}, true);
$('finestra-info').addEventListener('close', () => { if (inAscolto) { inAscolto = null; costruisciTasti(); } });
costruisciTasti();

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
  $('btn-cartella').querySelector('.voce').textContent = 'Apri foto';
  $('btn-file').hidden = true;
}
archivio.preparaCartellaDati(false).then(() => { catalogo.costruisci(); sincronizzaGuide(false); aggiornaSetupAvvio(); });
if (guide) guide.alImportate = () => sincronizzaGuide(false);
archivio.cartellaRicordata().then(async c => {
  if (!c) return;
  ricordata = c;
  // Se il permesso sulla cartella è già concesso (app installata, o «Consenti a ogni visita»), la si riapre da soli.
  try {
    if (c.queryPermission && (await c.queryPermission({ mode: 'readwrite' })) === 'granted' && !tutte.length) {
      const esito = await archivio.riapriCartella(c);
      if (esito && esito.voci.length && !tutte.length) { carica(esito); return; }
    }
  } catch { /* si lascia il pulsante «Riapri» */ }
  const b = $('btn-riapri');
  b.textContent = `Riapri «${c.name}»`; b.hidden = false;
  const b2 = document.querySelector('#benvenuto [data-m=riapri]'); if (b2) { b2.textContent = b.textContent; b2.hidden = false; }
});
aggiornaBarra();
sincronizzaAmbiente();


// Utile per le prove automatiche.
window.velum = { get visore() { return visore; }, guide, editor, varianti, aula, catalogo, griglia, miniature, get elenco() { return elenco; }, get tutte() { return tutte; }, get indice() { return indice; }, riscansiona, scheda, aggiornamenti, carica, setupConCartella, apriSetup, archivio, salvaOra, VERSIONE };
window.addEventListener('pagehide', () => { salvaOra(); if (catalogo) catalogo.salvaOra(); });
