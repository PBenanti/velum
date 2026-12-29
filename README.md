# Velum

Web app installabile per la composizione fotografica: guide sovrapposte alla foto, editing non distruttivo, proiezione su secondo schermo per l'aula, catalogo.

Il nome viene dal *velum* di Leon Battista Alberti (*De pictura*): un velo a fili attraverso cui il pittore studia proporzioni e composizione.

## Stato

**Nuovo aspetto «Grafite neutra»** (versione 0.14.0: albero delle cartelle, miniature fedeli, prospettiva da due linee, filtri su tutta la cartella, più guide importate insieme, simmetria dinamica estesa)

- manuale d'uso (`manuale.html`, tasto F1), disponibile anche senza rete
- scorciatoie configurabili dalla finestra delle informazioni; le scelte restano nel browser
- dispensa in PDF di una lezione: copertina e una pagina A4 orizzontale per foto, con variante, guide, annotazioni e, a richiesta, note del docente; il PDF è scritto dall'app, senza librerie

**Tappa 6, seconda parte: prospettiva e guide importate** (versione 0.11.0)

- correzione prospettica verticale e orizzontale, non distruttiva; il ritaglio resta sempre dentro l'immagine deformata; su canvas 2D (confronto, proiezione, esportazione) la deformazione è resa con una maglia di triangoli
- guide importate: disegni propri (PNG con trasparenza, SVG, WebP) conservati nel browser, fino a 24, ridotti a 1600 px sul lato lungo

**Tappa 6, prima parte: didattica** (versione 0.10.0)

- viste di analisi: bianco e nero, tre toni, due toni, masse sfocate, masse a tre toni, contorni; non modificano la foto, valgono anche in proiezione
- costruzione passo per passo: la guida scelta si monta un passo alla volta, con il nome di ciascun passo
- luce e colore: luminosità, contrasto, saturazione, bianco e nero; non distruttive, per variante, comprese in confronto, proiezione ed esportazione
- riapertura automatica dell'ultima cartella quando il permesso è già concesso

**Tappa 5, formati** (versione 0.8.0)

- DNG: si apre l'anteprima JPEG che la fotocamera ha sviluppato e messo nel file, senza caricare il file intero; un'etichetta sulla foto ne dà la misura e avverte quando è più piccola dell'immagine del sensore. Lo sviluppo del dato grezzo non c'è ancora
- HEIC e HEIF, con libheif dove il browser non li apre da solo
- metadati XMP di altri programmi (voto, etichetta colore, parole chiave, scartata): letti dal file `.xmp` accanto alla foto o dai dati dentro la foto, una sola volta e solo dove Velum non ha già un valore; Velum non scrive mai in quei file

- catalogo: griglia delle miniature (M) e striscia in basso (T), con le sottocartelle; le miniature si creano solo per le foto che si guardano e restano in copia nel browser
- voti in stelle, bandiere scelta e scartata, etichette colore, parole chiave; filtri per voto, bandiera, etichetta, parola, formato, nome, foto modificate; ordinamento per nome, data di scatto, voto
- dati di scatto letti dal file (fotocamera, obiettivo, focale, diaframma, tempo, ISO, data), mostrabili anche in proiezione
- lezioni: sequenze ordinate di foto, ciascuna con la variante da mostrare; «Avvia la lezione» limita lo sfoglio a quella sequenza
- coppie RAW e JPEG riconosciute: si lavora sul JPEG e la griglia segnala il RAW gemello

- apertura di una cartella (Chrome ed Edge), ricordata tra le sessioni; trascinamento di cartelle e file; ripiego sui singoli file negli altri browser
- scorrimento con le frecce
- visore WebGL2 con anteprima e tasselli a piena risoluzione, zoom sul cursore fino al 100% e oltre
- matrice proiettiva (omografia) già nel motore, per ritaglio, rotazione e prospettiva delle tappe successive
- formati: JPEG, PNG, WebP, AVIF, GIF, BMP, TIFF, DNG (anteprima incorporata), HEIC
- installabile e utilizzabile senza rete
- aula: finestra di proiezione con solo immagine e guide, da portare sul secondo schermo, aggiornata in tempo reale; in diretta o bloccata, schermo nero, vista singola, prima e dopo, varianti affiancate; puntatore, annotazioni con la penna, note del docente, nome della foto mostrato o nascosto
- guide interattive: punto di fuga (uno o due punti), orizzonte con livella, linee libere; i punti si trascinano sull'immagine e si agganciano a nodi e linee delle altre guide (Alt sospende l'aggancio)
- due ambienti: Catalogo (griglia, filtri, lezioni) e Studio (una foto, con sezioni richiudibili: Lezione e proiezione, Guide, Analisi, Modifica, Varianti, Esporta); tema scuro o chiaro; comando della proiezione sempre in alto a destra
- quindici guide geometriche sommabili: terzi, griglia phi, quinti, griglia libera, centro e assi, diagonali, metodo diagonale, triangoli aurei, spirale aurea, rettangoli aurei, armatura armonica, simmetria dinamica, rettangoli radice, ribaltamento del quadrato, formati sovrapposti
- per ogni guida: colore, opacità, spessore, ribaltamenti, rotazione, proporzione adattata o vera; alone di contrasto per la proiezione
- editing non distruttivo: ritaglio libero o a formato, rotazione fine ±45°, raddrizzamento tracciando una linea, passi di 90°, specchio, annulla e ripeti, ritorno all'originale
- le guide si disegnano dentro la cornice di ritaglio mentre la si sposta
- varianti: più ritagli della stessa foto, ciascuno con nome e guide proprie, confrontabili affiancati (V)
- esportazione in JPEG, PNG o WebP, a piena risoluzione o con lato lungo scelto, con le guide impresse a richiesta; una variante o tutte insieme, senza mai sovrascrivere file esistenti
- versione in uso sempre visibile accanto al nome, con avviso e pulsante «Aggiorna ora» quando ne esiste una nuova

Le foto non lasciano mai il computer.

## Ricette

L'originale non viene mai riscritto. Le modifiche di una foto sono una «ricetta» salvata in `nome.estensione.compo.json` accanto alla foto, quando la cartella è aperta con «Apri cartella»; una copia resta nel browser. La ricetta contiene orientamento, specchio, angolo, ritaglio in coordinate normalizzate, formato e le guide attive.

## Cartella dei dati

Di norma catalogo e ricette stanno accanto alle foto. Dal Catalogo, colonna di sinistra, sezione Archivio, si può scegliere una cartella a parte, per esempio dentro OneDrive o Google Drive sincronizzati sul computer: Velum scrive in quella cartella e la copia nel cloud la fa il programma di sincronizzazione. Per ogni cartella di foto si crea una sottocartella con lo stesso nome, con dentro `velum-catalogo.json` e le ricette, negli stessi percorsi delle foto. Due cartelle di foto con lo stesso nome condividerebbero la sottocartella: vanno tenute con nomi diversi. In lettura Velum guarda sia la cartella dei dati sia accanto alla foto e usa la versione più recente; in scrittura usa la cartella dei dati, e solo se non è raggiungibile ripiega accanto alle foto. Le miniature restano una copia locale del browser.

## Catalogo

Voti, bandiere, etichette, parole chiave e lezioni stanno nel file `velum-catalogo.json` nella cartella aperta, oltre che nel browser: se si cancellano i dati del browser, alla riapertura della cartella il catalogo si ricostruisce dal file. I dati di scatto e le miniature sono solo copie locali e si rigenerano. «Rileggi cartella» ritrova le foto aggiunte, tolte o spostate; una foto spostata o rinominata conserva voti e parole se dimensione e data del file non sono cambiate. Le cartelle il cui nome comincia con un punto o con `_` non vengono lette.

## Scorciatoie

Sono i tasti predefiniti: quelli delle azioni si cambiano dalla finestra delle informazioni (`?`).

| Tasto | Azione |
| --- | --- |
| Ctrl+O | Apri una cartella |
| ← → | Foto precedente e successiva |
| Home, Fine | Prima e ultima foto |
| F | Adatta alla finestra |
| Z | Zoom al 100% |
| M | Griglia delle miniature |
| T | Striscia delle miniature |
| 0–5 | Voto in stelle |
| 6–9 | Etichetta rossa, gialla, verde, blu |
| S, R, U | Scelta, scartata, nessuna bandiera |
| + − | Ingrandisci e riduci |
| O | Guida successiva |
| , . | Costruzione della guida: passo indietro e avanti |
| I | Vista di analisi successiva |
| Maiusc+O | Orienta la guida |
| H | Nascondi e mostra le guide |
| G | Pannello delle guide |
| C | Ritaglia e ruota; Invio o Esc per finire |
| X | Scambia verticale e orizzontale |
| L | Raddrizza tracciando una linea |
| [ ] | Ruota di 90° |
| Ctrl+Z, Ctrl+Maiusc+Z | Annulla e ripeti |
| V | Confronta le varianti |
| P | Apri la proiezione |
| B | Blocca e sblocca la proiezione |
| N | Schermo nero |
| A | Penna per le annotazioni |
| D | Diagnostica: memoria e tasselli |
| ? | Informazioni |

## Versioni e aggiornamenti

Il numero di versione sta in tre posti che devono coincidere: `js/versione.js`, `version.json`, `sw.js` (lo verifica `tests/versione.test.mjs`). L'app chiede `version.json` alla rete all'avvio, ogni dieci minuti e quando torna in primo piano. Una versione nuova si scarica in sottofondo ed entra in uso solo con «Aggiorna ora», così il codice in esecuzione corrisponde sempre al numero mostrato.

## Struttura

Nessun passaggio di compilazione: file statici, moduli JavaScript.

- `index.html`, `css/app.css`
- `js/main.js` interfaccia e scorciatoie
- `js/viewer.js` visore WebGL2 a tasselli
- `js/decode.js` decodifica delle immagini
- `js/files.js` cartelle e file
- `js/overlays.js` geometria delle guide (modulo puro)
- `js/guide.js` pannello e disegno delle guide
- `js/geometria.js` geometria di ritaglio e rotazione (modulo puro)
- `js/ritaglio.js` editor: cornice, comandi, cronologia
- `js/varianti.js` varianti, confronto, pannello di esportazione
- `js/resa.js`, `js/esporta.js` resa su canvas e salvataggio dei file esportati
- `js/aula.js`, `proiezione.html`, `js/proiezione.js` aula e finestra di proiezione (canale tra finestre della stessa app)
- `js/catalogo.js`, `js/griglia.js`, `js/miniature.js`, `js/exif.js` catalogo, griglia e striscia, miniature, dati di scatto
- `js/tasti.js` scorciatoie configurabili (modulo puro)
- `js/pdf.js`, `js/lezione-pdf.js` scrittura del PDF e dispensa di una lezione
- `manuale.html` manuale d'uso
- `js/importate.js` guide importate (archivio nel browser)
- `js/aspetto.js` regolazioni di luce e colore e viste di analisi (modulo puro)
- `js/dng.js`, `js/xmp.js` lettura dei DNG e dei metadati XMP (moduli puri)
- `js/versione.js`, `js/aggiornamenti.js`, `version.json` versione e aggiornamenti
- `tests/overlays.test.mjs` test: `node --test tests/*.test.mjs`
- `sw.js`, `manifest.webmanifest` installazione e uso senza rete
- `vendor/` UTIF.js e pako (licenza MIT) per i TIFF; libheif (licenza LGPL 3.0, file non modificato, testo della licenza accanto) per gli HEIC

## Pubblicazione

GitHub Pages dal ramo `main`, cartella radice.

## Licenza

Vedi `LICENSE`. Uso personale e amatoriale; ogni uso commerciale è vietato senza licenza scritta.
