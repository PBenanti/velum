# Velum

Web app installabile per la composizione fotografica: guide sovrapposte alla foto, editing non distruttivo, proiezione su secondo schermo per l'aula, catalogo.

Il nome viene dal *velum* di Leon Battista Alberti (*De pictura*): un velo a fili attraverso cui il pittore studia proporzioni e composizione.

## Stato

**Tappa 3, proiezione per l'aula** (versione 0.6.0)

- apertura di una cartella (Chrome ed Edge), ricordata tra le sessioni; trascinamento di cartelle e file; ripiego sui singoli file negli altri browser
- scorrimento con le frecce
- visore WebGL2 con anteprima e tasselli a piena risoluzione, zoom sul cursore fino al 100% e oltre
- matrice proiettiva (omografia) già nel motore, per ritaglio, rotazione e prospettiva delle tappe successive
- formati: JPEG, PNG, WebP, AVIF, GIF, BMP, TIFF
- installabile e utilizzabile senza rete
- aula: finestra di proiezione con solo immagine e guide, da portare sul secondo schermo, aggiornata in tempo reale; in diretta o bloccata, schermo nero, vista singola, prima e dopo, varianti affiancate; puntatore, annotazioni con la penna, note del docente, nome della foto mostrato o nascosto
- guide interattive: punto di fuga (uno o due punti), orizzonte con livella, linee libere; i punti si trascinano sull'immagine e si agganciano a nodi e linee delle altre guide (Alt sospende l'aggancio)
- pannello a schede: Modifica, Guide, Esporta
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

## Scorciatoie

| Tasto | Azione |
| --- | --- |
| Ctrl+O | Apri una cartella |
| ← → | Foto precedente e successiva |
| Home, Fine | Prima e ultima foto |
| F | Adatta alla finestra |
| 1 | Zoom al 100% |
| + − | Ingrandisci e riduci |
| O | Guida successiva |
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
- `js/versione.js`, `js/aggiornamenti.js`, `version.json` versione e aggiornamenti
- `tests/overlays.test.mjs` test: `node --test tests/*.test.mjs`
- `sw.js`, `manifest.webmanifest` installazione e uso senza rete
- `vendor/` UTIF.js e pako (licenza MIT) per i TIFF

## Pubblicazione

GitHub Pages dal ramo `main`, cartella radice.

## Licenza

Vedi `LICENSE`. Uso personale e amatoriale; ogni uso commerciale è vietato senza licenza scritta.
