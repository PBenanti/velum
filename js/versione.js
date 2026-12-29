// Versione dell'app. Va tenuta uguale in version.json e in sw.js: lo verifica tests/versione.test.mjs.
export const VERSIONE = '0.28.1';
export const DATA = '2026-12-29';

// Le novità più recenti per prime.
export const NOVITA = [
  { v: '0.28.1', data: '2026-12-29', voci: [
    'Guida alla composizione: il PDF si scarica anche dal frontespizio, con un pulsante in evidenza, oltre che dalla barra in alto.',
  ] },
  { v: '0.28.0', data: '2026-12-29', voci: [
    'Guida alla composizione in PDF: 148 pagine in formato libro, con copertina, colophon, indice con i numeri di pagina, aperture di parte ed elenco delle tavole. Si scarica dal pulsante «Scarica il PDF» nella guida.',
    'Nel PDF ogni tavola compare due volte, senza linee e con la guida sovrapposta; il carattere è EB Garamond.',
    'Guida: commenti alle quattro tavole del capitolo 4 che ne erano prive; correzioni dopo la verifica delle fonti e un secondo esame dei capitoli 5-10 e 17-20.',
  ] },
  { v: '0.27.0', data: '2026-12-29', voci: [
    'Guida alla composizione «L’ordine e lo scarto»: completa, venti capitoli in cinque parti. Si aggiunge la parte quinta, «I generi»: capitoli 17 (Paesaggio), 18 (Ritratto), 19 (Strada e reportage) e 20 (Architettura, natura morta, movimento).',
    'Due nuove tavole di pubblico dominio: Blossfeldt e Muybridge. In tutto cinquantadue.',
  ] },
  { v: '0.26.0', data: '2026-12-29', voci: [
    'Guida alla composizione: la parte quarta, «La storia», è completa. Capitolo 15 (Da dove vengono le regole), con una cronologia dal 1435 al 2006, e capitolo 16 (Chi le ha contestate).',
  ] },
  { v: '0.25.0', data: '2026-12-29', voci: [
    'Guida alla composizione: la parte terza, «Lo scarto», è completa. Capitoli 11 (Rompere la griglia), 12 (Tensione e squilibrio), 13 (Contro la prospettiva) e 14 (Il caso e l’istante), con tredici tavole commentate.',
  ] },
  { v: '0.24.0', data: '2026-12-29', voci: [
    'Guida alla composizione: la parte seconda, «L’armonia», è completa. Capitoli 5 (Le diagonali), 6 (La sezione aurea), 7 (Le armature), 8 (Equilibrio e ritmo), 9 (Profondità) e 10 (Luce, tono, colore), con diciannove tavole commentate.',
    'I primi dieci capitoli della guida si leggono di seguito, dal frontespizio.',
  ] },
  { v: '0.23.0', data: '2026-12-29', voci: [
    'Guida alla composizione: la parte prima, «Guardare», è completa. Capitoli 1 (La cornice), 2 (Vedere prima di misurare) e 3 (Come guarda l’occhio), con otto tavole commentate.',
  ] },
  { v: '0.22.5', data: '2026-12-29', voci: [
    'Guida alla composizione: la «Torre della radio di Berlino» di Moholy-Nagy ora è la veduta a piombo in positivo, al posto della stampa in negativo.',
  ] },
  { v: '0.22.4', data: '2026-12-29', voci: [
    'Guida alla composizione: aggiunta all’Atlante la fotografia di Robert Capa a Omaha Beach, per il mosso. In tutto cinquanta tavole.',
  ] },
  { v: '0.22.3', data: '2026-12-29', voci: [
    'Guida alla composizione: aggiunti all’Atlante i «Balconi del Bauhaus» di Moholy-Nagy. In tutto quarantanove tavole.',
  ] },
  { v: '0.22.2', data: '2026-12-29', voci: [
    'Guida alla composizione: aggiunta all’Atlante «Migrant Mother» di Dorothea Lange. In tutto quarantotto tavole.',
  ] },
  { v: '0.22.1', data: '2026-12-29', voci: [
    'Le fotografie della guida non vengono più scaricate tutte all’installazione dell’app (erano 28 MB): si caricano quando si apre la guida.',
  ] },
  { v: '0.22.0', data: '2026-12-29', voci: [
    'Guida alla composizione: ventitré immagini di pubblico dominio nell’Atlante, da Le Gray a Hokusai, ciascuna con il collegamento alla fonte. In tutto quarantasette tavole.',
    'Capitolo 4: le tavole di Le Gray, Emerson e Adams ora mostrano l’immagine.',
  ] },
  { v: '0.21.4', data: '2026-12-29', voci: [
    'Guida alla composizione: la tavola di Ghirri ora è il fotogramma intero, non più il ritaglio allungato.',
  ] },
  { v: '0.21.3', data: '2026-12-29', voci: [
    'Guida alla composizione: aggiunta all’Atlante la tipologia dei Becher. In tutto ventiquattro tavole.',
  ] },
  { v: '0.21.2', data: '2026-12-29', voci: [
    'Guida alla composizione: aggiunta all’Atlante la tavola di William Klein. In tutto ventitré fotografie.',
  ] },
  { v: '0.21.1', data: '2026-12-29', voci: [
    'Guida alla composizione: tre ritratti nell’Atlante delle tavole. In tutto ventidue fotografie.',
  ] },
  { v: '0.21.0', data: '2026-12-29', voci: [
    'Guida alla composizione: altre dodici fotografie nell’Atlante delle tavole, quelle della parte sullo scarto. In tutto diciannove.',
  ] },
  { v: '0.20.0', data: '2026-12-29', voci: [
    'Guida alla composizione: prime sette fotografie montate, con il selettore «Originale» e guide sovrapposte. Si vedono tutte nell’Atlante delle tavole, in testa all’indice.',
    'Capitolo 4: due tavole commentate, con le misure di che cosa torna e che cosa no.',
  ] },
  { v: '0.19.0', data: '2026-12-29', voci: [
    'Guida alla composizione «L’ordine e lo scarto»: si apre in una finestra a parte dal menu o con F2. Per ora il frontespizio, l’indice dei venti capitoli e il capitolo 4, «Dividere il campo».',
    'Le figure della guida sono tracciate dallo stesso motore di Velum e si montano un passo alla volta. Due fondi, da lettura e da aula; ogni capitolo si stampa.',
    'Le tavole con le fotografie sono in preparazione: compaiono con autore, titolo, fonte e stato dei diritti, in attesa delle immagini.',
  ] },
  { v: '0.18.0', data: '2026-12-29', voci: [
    'Icone, terza e ultima tappa: menu, barra di stato e Catalogo. Tutta l’interfaccia usa ora lo stesso set.',
    'Barra di stato: Striscia e Pannello sono due pulsanti di sola icona, con il nome che compare al passaggio del mouse; lo sfondo della scena ha la sua icona al posto della parola.',
    'Catalogo: stelle e bandiere disegnate, icone su Rileggi, sui comandi delle lezioni e sui titoli di Cartelle, Filtri, Lezioni e Archivio.',
  ] },
  { v: '0.17.0', data: '2026-12-29', voci: [
    'Icone, seconda tappa: il pannello dello Studio. Un’icona sul titolo di ciascuna delle sei sezioni, e sui comandi di guide, ritaglio, varianti, esportazione, lezione e proiezione.',
    'Guide: Visibili, Alone e Aggancio sono ora tre pulsanti con icona al posto delle caselle; ribalta, ruota e passi di costruzione hanno il loro disegno.',
    'Ritaglio: icone per ritaglia, raddrizza, linee convergenti, scambia, ruota e specchia. Le operazioni sulla foto hanno una cornice chiusa, quelle sulle guide forme aperte.',
  ] },
  { v: '0.16.0', data: '2026-12-29', voci: [
    'Icone, prima tappa: barra in alto, proiezione, lavagna e barra della lezione. Un solo set disegnato per Velum, a contorno, che segue da solo tema e stato.',
    'Proiezione: onde per «In diretta», schermo con lucchetto per «Bloccata», schermo oscurato per «Nero»; «Chiudi» ha il testo ed è staccato dai tre stati.',
    'Barra della lezione: frecce con l’asta per le foto, triangolo con barretta per i passi della costruzione, e un pulsante nuovo per mostrare la guida intera.',
    'Catalogo/Studio e i tre stati della proiezione sono ora dichiarati come scelte tra alternative: con il fuoco su una, le frecce passano alla vicina.',
  ] },
  { v: '0.15.0', data: '2026-12-29', voci: [
    'Prima configurazione: al primo avvio la schermata iniziale chiede dove tenere i dati, in una cartella a parte (per esempio dentro OneDrive o Google Drive sincronizzati) oppure accanto alle foto.',
    'Alla scelta della cartella Velum controlla di poterci scrivere e riconosce i dati già presenti: cataloghi e guide importate arrivati da un altro computer o da una cartella condivisa.',
    'Menu ≡, «Cartella dei dati»: lo stato attuale, come usarla con più computer e in condivisione, e i comandi per cambiarla o ricollegarla. La schermata iniziale mostra sempre dove stanno i dati.',
  ] },
  { v: '0.14.0', data: '2026-12-29', voci: [
    'Catalogo: albero delle cartelle nella colonna di sinistra. Un clic mostra le foto di quella cartella, con o senza le sottocartelle.',
    'Miniature fedeli: griglia, striscia e sequenza della lezione mostrano la foto com’è ora, con ritaglio, rotazione, prospettiva, luce e colore.',
    'Prospettiva tracciando due linee: nella sezione Ritaglio, «Traccia due linee convergenti» raddrizza due spigoli che dovrebbero essere paralleli, verticali o orizzontali.',
    'Filtri su tutta la cartella: all’apertura Velum legge in pochi istanti misure, dati di scatto e voti dati in altri programmi, senza aspettare le miniature.',
    'Guide importate: più disegni attivi insieme, una tessera ciascuno. Con una cartella dei dati, i disegni vi sono copiati e si ritrovano su un altro computer.',
    'Simmetria dinamica: opzione «Griglia estesa», con i lati dei rettangoli reciproci, le parallele per gli incroci con le diagonali e le mediane.',
  ] },
  { v: '0.13.1', data: '2026-12-29', voci: [
    'Manuale riscritto sui due ambienti, con tredici schermate dell’app: Catalogo, Studio, guide, viste, ritaglio, varianti, lezione, proiezione in diretta e bloccata, tema chiaro.',
    'La barra di stato e il titolo della sezione Guide seguono subito le guide attivate o tolte.',
    'Nello Studio, sezione Lezione e proiezione, i pulsanti per aggiungere la foto alla lezione scelta e per avviarla.',
  ] },
  { v: '0.13.0', data: '2026-12-29', voci: [
    'Nuovo aspetto «Grafite neutra»: grigi senza dominante attorno alla foto, accento blu, tema chiaro a scelta dal menu, sfondo della scena a scelta dalla barra di stato.',
    'Due ambienti al posto delle quattro schede: Catalogo (griglia, filtri, foto scelta, lezioni) e Studio (una foto alla volta, con sezioni richiudibili).',
    'Proiezione sempre in alto a destra: In diretta, Bloccata, Nero. A proiezione bloccata una cornice ambra circonda la foto, e nel pannello si vede ciò che vedono gli studenti.',
    'Guide: in testa quelle attive con i loro comandi, sotto le tessere con il disegno di ciascuna, raggruppate per famiglie.',
    'Lezione nello Studio: sequenza nel pannello e comandi precedente, passo, successiva sotto la foto. Barra di stato in basso con zoom, salvataggio e versione.',
  ] },
  { v: '0.12.0', data: '2026-12-29', voci: [
    'Manuale d\'uso dentro l\'app: tasto F1, oppure dalla finestra delle informazioni.',
    'Scorciatoie configurabili: nella finestra delle informazioni un clic su un tasto permette di cambiarlo. Con le tastiere italiane ora funzionano anche i tasti che richiedono AltGr.',
    'Dispensa in PDF: dalla sezione Lezioni si esporta la lezione, una pagina per foto con variante, guide, annotazioni e, a richiesta, note del docente.',
  ] },
  { v: '0.11.0', data: '2026-12-29', voci: [
    'Correzione prospettica nella scheda Modifica: due cursori, verticale e orizzontale, per raddrizzare le linee che convergono. Non distruttiva, con ritaglio, confronto, proiezione ed esportazione.',
    'Guide importate: un proprio disegno (PNG con trasparenza, SVG, WebP) si sovrappone alle foto come le altre guide, anche in proiezione e in esportazione.',
  ] },
  { v: '0.10.0', data: '2026-12-29', voci: [
    'Viste di analisi (tasto I, scheda Guide): bianco e nero, tre toni, due toni, masse sfocate, masse a tre toni, contorni. Non modificano la foto e arrivano anche in proiezione.',
    'Costruzione passo per passo delle guide (tasti virgola e punto): la guida scelta si monta una linea alla volta, con il nome di ogni passo.',
    'Luce e colore nella scheda Modifica: luminosità, contrasto, saturazione, bianco e nero. Non distruttive, per variante, comprese in esportazione e proiezione.',
    'Se il permesso sulla cartella è già concesso, l\'ultima cartella si riapre da sola all\'avvio.',
  ] },
  { v: '0.9.0', data: '2026-12-29', voci: [
    'Cartella dei dati: nella scheda Catalogo, sezione Archivio, si sceglie dove salvare catalogo, modifiche e annotazioni, per esempio una cartella di OneDrive o Google Drive sincronizzata sul computer.',
    'Le modifiche già salvate accanto alle foto continuano a essere lette e si possono copiare nella cartella dei dati con un pulsante.',
    'Se la cartella dei dati non è raggiungibile, Velum lo dice, salva accanto alle foto e alla riconnessione usa per ogni foto la versione più recente.',
  ] },
  { v: '0.8.0', data: '2026-12-29', voci: [
    'DNG (Leica, Ricoh e altri): si apre l\'anteprima già sviluppata dalla fotocamera; un\'etichetta sulla foto ne dice la misura e avverte se è più piccola del sensore.',
    'HEIC: le foto del telefono si aprono anche in Chrome ed Edge.',
    'Voti, etichette colore e parole chiave dati in Lightroom, Capture One o Bridge vengono letti (file .xmp accanto alla foto o dati dentro la foto), senza mai scrivere in quei file.',
    'Una foto che non si apre ora lo dice a tutto schermo, invece di lasciare visibile la precedente.',
  ] },
  { v: '0.7.0', data: '2026-12-29', voci: [
    'Catalogo: griglia delle miniature (M) e striscia in basso (T), anche con le sottocartelle.',
    'Voti in stelle, bandiere, etichette colore e parole chiave; filtri e ordinamento; dati di scatto letti dal file.',
    'Lezioni: sequenze ordinate di foto, ciascuna con la sua variante. Voti e lezioni stanno anche in un file dentro la cartella.',
    'Attenzione: lo zoom al 100% passa dal tasto 1 al tasto Z, perché i numeri ora danno il voto. Esporta è nella scheda Modifica.',
  ] },
  { v: '0.6.0', data: '2026-12-28', voci: [
    'Aula: finestra di proiezione con solo immagine e guide, da portare sul secondo schermo; segue i comandi in tempo reale.',
    'In diretta o bloccata, schermo nero, vista singola, prima e dopo, varianti affiancate; sfondo e spessore delle linee regolabili.',
    'Puntatore, annotazioni a mano con la penna, note del docente per ogni foto, nome della foto mostrato o nascosto.',
  ] },
  { v: '0.5.0', data: '2026-12-28', voci: [
    'Guide interattive: punto di fuga, orizzonte con livella, linee libere; i punti si trascinano e si agganciano a nodi e linee delle altre guide.',
    'Pannello a schede (Modifica, Guide, Esporta): tutto raggiungibile senza scorrere a lungo; i comandi di una guida stanno sotto la guida scelta.',
    'Correzioni di visibilità: contatore su una riga, maniglie e misure del ritaglio sempre visibili, pulsante di chiusura in alto nella finestra informazioni.',
  ] },
  { v: '0.4.0', data: '2026-12-28', voci: [
    'Indicatore della versione in uso e avviso quando ne esiste una nuova, con pulsante «Aggiorna ora».',
    'Varianti: più ritagli della stessa foto, con nome, confrontabili affiancati.',
    'Esportazione in JPEG, PNG o WebP, anche con le guide impresse e per tutte le varianti insieme.',
  ] },
  { v: '0.3.0', data: '2026-12-28', voci: ['Ritaglio, rotazione fine, raddrizzamento, passi di 90°, specchio, annulla e ripeti.', 'Ricetta salvata accanto alla foto in un file «.compo.json».'] },
  { v: '0.2.0', data: '2026-12-28', voci: ['Quindici guide di composizione sommabili, con colore, opacità, spessore e orientamento.'] },
  { v: '0.1.0', data: '2026-12-28', voci: ['Apertura delle cartelle e visore a piena risoluzione.'] },
];

// Confronta due versioni «a.b.c»: negativo se x è più vecchia di y.
export function confronta(x, y) {
  const a = String(x).split('.').map(n => parseInt(n, 10) || 0), b = String(y).split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0);
  return 0;
}
