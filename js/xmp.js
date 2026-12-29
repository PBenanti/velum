// Lettura dei metadati XMP scritti da altri programmi (Lightroom, Capture One, darktable, Bridge):
// voto, etichetta colore, parole chiave. Velum li legge soltanto, non scrive mai in quei file.
// Modulo puro, verificato da tests/xmp.test.mjs.

const ETICHETTE = {
  red: 'rosso', rosso: 'rosso', yellow: 'giallo', giallo: 'giallo', green: 'verde', verde: 'verde',
  blue: 'blu', blu: 'blu', purple: 'viola', viola: 'viola', porpora: 'viola',
};
const pulisci = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim();

function campo(testo, nome) {
  const n = nome.replace(':', '\\:');
  let m = new RegExp(`\\b${n}\\s*=\\s*"([^"]*)"`).exec(testo) || new RegExp(`\\b${n}\\s*=\\s*'([^']*)'`).exec(testo);
  if (m) return pulisci(m[1]);
  m = new RegExp(`<${n}[^>]*>([^<]*)</${n}>`).exec(testo);
  return m ? pulisci(m[1]) : null;
}

// Restituisce { voto?, bandiera?, colore?, parole? } con i soli campi trovati, oppure null.
export function leggiXmp(testo) {
  if (typeof testo !== 'string' || !/x:xmpmeta|rdf:RDF/.test(testo)) return null;
  const out = {};
  const voto = campo(testo, 'xmp:Rating');
  if (voto !== null && voto !== '') {
    const n = Math.round(Number(voto));
    if (n >= 1 && n <= 5) out.voto = n; else if (n === -1) out.bandiera = -1;     // −1 in Bridge e Lightroom vuol dire «scartata»
  }
  const etichetta = campo(testo, 'xmp:Label');
  if (etichetta) { const c = ETICHETTE[etichetta.toLowerCase()]; if (c) out.colore = c; }
  const sogg = /<dc:subject[^>]*>([\s\S]*?)<\/dc:subject>/.exec(testo);
  if (sogg) {
    const parole = [...sogg[1].matchAll(/<rdf:li[^>]*>([^<]*)<\/rdf:li>/g)].map(m => pulisci(m[1]).toLowerCase()).filter(Boolean);
    if (parole.length) out.parole = [...new Set(parole)].slice(0, 40);
  }
  return Object.keys(out).length ? out : null;
}

// Cerca un pacchetto XMP dentro i primi ottetti di un file (JPEG, TIFF): restituisce il testo o null.
export function estraiXmp(buffer) {
  const o = new Uint8Array(buffer);
  const cerca = (ago, da) => { const a = [...ago].map(c => c.charCodeAt(0)); esterno: for (let i = da; i <= o.length - a.length; i++) { for (let k = 0; k < a.length; k++) if (o[i + k] !== a[k]) continue esterno; return i; } return -1; };
  const inizio = cerca('<x:xmpmeta', 0); if (inizio < 0) return null;
  const fine = cerca('</x:xmpmeta>', inizio); if (fine < 0) return null;
  return new TextDecoder('utf-8').decode(o.subarray(inizio, fine + 12));
}

// Unisce i metadati letti a quelli di Velum senza mai sostituire ciò che l'utente ha già deciso in Velum.
// Restituisce l'elenco dei campi importati.
export function unisci(meta, xmp) {
  const presi = [];
  if (!xmp) return presi;
  if (xmp.voto && !meta.voto) { meta.voto = xmp.voto; presi.push('voto'); }
  if (xmp.bandiera && !meta.bandiera) { meta.bandiera = xmp.bandiera; presi.push('bandiera'); }
  if (xmp.colore && !meta.colore) { meta.colore = xmp.colore; presi.push('colore'); }
  if (xmp.parole && xmp.parole.length && !(meta.parole && meta.parole.length)) { meta.parole = [...xmp.parole]; presi.push('parole'); }
  return presi;
}
