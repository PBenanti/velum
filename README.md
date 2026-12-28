# Velum

Web app installabile per la composizione fotografica: guide sovrapposte alla foto, editing non distruttivo, proiezione su secondo schermo per l'aula, catalogo.

Il nome viene dal *velum* di Leon Battista Alberti (*De pictura*): un velo a fili attraverso cui il pittore studia proporzioni e composizione.

## Stato

**Tappa 0, fondamenta** (versione 0.1.0)

- apertura di una cartella (Chrome ed Edge), ricordata tra le sessioni; trascinamento di cartelle e file; ripiego sui singoli file negli altri browser
- scorrimento con le frecce
- visore WebGL2 con anteprima e tasselli a piena risoluzione, zoom sul cursore fino al 100% e oltre
- matrice proiettiva (omografia) già nel motore, per ritaglio, rotazione e prospettiva delle tappe successive
- formati: JPEG, PNG, WebP, AVIF, GIF, BMP, TIFF
- installabile e utilizzabile senza rete

Le foto non lasciano mai il computer.

## Scorciatoie

| Tasto | Azione |
| --- | --- |
| Ctrl+O | Apri una cartella |
| ← → | Foto precedente e successiva |
| Home, Fine | Prima e ultima foto |
| F | Adatta alla finestra |
| 1 | Zoom al 100% |
| + − | Ingrandisci e riduci |
| D | Diagnostica: memoria e tasselli |
| ? | Informazioni |

## Struttura

Nessun passaggio di compilazione: file statici, moduli JavaScript.

- `index.html`, `css/app.css`
- `js/main.js` interfaccia e scorciatoie
- `js/viewer.js` visore WebGL2 a tasselli
- `js/decode.js` decodifica delle immagini
- `js/files.js` cartelle e file
- `sw.js`, `manifest.webmanifest` installazione e uso senza rete
- `vendor/` UTIF.js e pako (licenza MIT) per i TIFF

## Pubblicazione

GitHub Pages dal ramo `main`, cartella radice.

## Licenza

Vedi `LICENSE`. Uso personale e amatoriale; ogni uso commerciale è vietato senza licenza scritta.
