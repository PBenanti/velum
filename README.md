# Velum

Web app installabile per la composizione fotografica: guide sovrapposte alla foto, editing non distruttivo, proiezione su secondo schermo per l'aula, catalogo.

Il nome viene dal *velum* di Leon Battista Alberti (*De pictura*): un velo a fili attraverso cui il pittore studia proporzioni e composizione.

## Stato

**Tappa 2a, ritaglio e ricetta** (versione 0.3.0)

- apertura di una cartella (Chrome ed Edge), ricordata tra le sessioni; trascinamento di cartelle e file; ripiego sui singoli file negli altri browser
- scorrimento con le frecce
- visore WebGL2 con anteprima e tasselli a piena risoluzione, zoom sul cursore fino al 100% e oltre
- matrice proiettiva (omografia) già nel motore, per ritaglio, rotazione e prospettiva delle tappe successive
- formati: JPEG, PNG, WebP, AVIF, GIF, BMP, TIFF
- installabile e utilizzabile senza rete
- quindici guide geometriche sommabili: terzi, griglia phi, quinti, griglia libera, centro e assi, diagonali, metodo diagonale, triangoli aurei, spirale aurea, rettangoli aurei, armatura armonica, simmetria dinamica, rettangoli radice, ribaltamento del quadrato, formati sovrapposti
- per ogni guida: colore, opacità, spessore, ribaltamenti, rotazione, proporzione adattata o vera; alone di contrasto per la proiezione
- editing non distruttivo: ritaglio libero o a formato, rotazione fine ±45°, raddrizzamento tracciando una linea, passi di 90°, specchio, annulla e ripeti, ritorno all'originale
- le guide si disegnano dentro la cornice di ritaglio mentre la si sposta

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
| D | Diagnostica: memoria e tasselli |
| ? | Informazioni |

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
- `tests/overlays.test.mjs` test: `node --test tests/overlays.test.mjs tests/geometria.test.mjs`
- `sw.js`, `manifest.webmanifest` installazione e uso senza rete
- `vendor/` UTIF.js e pako (licenza MIT) per i TIFF

## Pubblicazione

GitHub Pages dal ramo `main`, cartella radice.

## Licenza

Vedi `LICENSE`. Uso personale e amatoriale; ogni uso commerciale è vietato senza licenza scritta.
