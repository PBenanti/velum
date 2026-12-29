// Lettura minima dei dati di scatto (EXIF) da un file JPEG. Modulo puro, verificato da tests/exif.test.mjs.
// Basta la prima parte del file: i dati stanno nel segmento APP1, subito dopo l'inizio.

const TIPO_LUNGHEZZA = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

function leggiIfd(v, base, inizio, le) {
  const voci = new Map();
  if (inizio <= 0 || base + inizio + 2 > v.byteLength) return voci;
  const n = v.getUint16(base + inizio, le);
  for (let i = 0; i < n; i++) {
    const p = base + inizio + 2 + i * 12;
    if (p + 12 > v.byteLength) break;
    const tag = v.getUint16(p, le), tipo = v.getUint16(p + 2, le), quanti = v.getUint32(p + 4, le);
    const lung = (TIPO_LUNGHEZZA[tipo] || 0) * quanti;
    if (!lung || quanti > 4096) continue;
    const dove = lung <= 4 ? p + 8 : base + v.getUint32(p + 8, le);
    if (dove < 0 || dove + lung > v.byteLength) continue;
    let val = null;
    if (tipo === 2) {
      let s = ''; for (let k = 0; k < quanti; k++) { const c = v.getUint8(dove + k); if (!c) break; s += String.fromCharCode(c); }
      val = s.trim();
    } else if (tipo === 3) val = v.getUint16(dove, le);
    else if (tipo === 4) val = v.getUint32(dove, le);
    else if (tipo === 9) val = v.getInt32(dove, le);
    else if (tipo === 5) { const d = v.getUint32(dove + 4, le); val = d ? v.getUint32(dove, le) / d : null; }
    else if (tipo === 10) { const d = v.getInt32(dove + 4, le); val = d ? v.getInt32(dove, le) / d : null; }
    if (val !== null && val !== '') voci.set(tag, val);
  }
  return voci;
}

export function tempoLeggibile(t) {
  if (!(t > 0)) return '';
  if (t >= 0.4) return (Math.round(t * 10) / 10).toString().replace('.', ',') + ' s';
  return '1/' + Math.round(1 / t) + ' s';
}

// Dai due indici (principale ed EXIF) ricava i campi usati da Velum. I valori possono essere scalari o liste di un elemento.
export function campiScatto(ifd0, exif, out = {}) {
  const v = (m, tag) => { const x = m.get(tag); return Array.isArray(x) ? x[0] : x; };
  const marca = v(ifd0, 0x010F), modello = v(ifd0, 0x0110);
  if (modello) out.fotocamera = marca && !String(modello).toLowerCase().startsWith(String(marca).toLowerCase().split(' ')[0]) ? `${marca} ${modello}` : modello;
  else if (marca) out.fotocamera = marca;
  if (v(ifd0, 0x0112)) out.orientamento = v(ifd0, 0x0112);
  const data = v(exif, 0x9003) || v(ifd0, 0x0132);
  if (typeof data === 'string' && /^\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}/.test(data)) out.data = data.slice(0, 10).replace(/:/g, '-') + 'T' + data.slice(11, 19);
  if (v(exif, 0x829A) > 0) { out.tempo = v(exif, 0x829A); out.tempoTesto = tempoLeggibile(out.tempo); }
  if (v(exif, 0x829D) > 0) out.diaframma = Math.round(v(exif, 0x829D) * 10) / 10;
  const iso = v(exif, 0x8827) || v(ifd0, 0x8827); if (iso > 0) out.iso = iso;
  if (v(exif, 0x920A) > 0) out.focale = Math.round(v(exif, 0x920A) * 10) / 10;
  const lente = v(exif, 0xA434); if (lente && typeof lente === 'string') out.obiettivo = lente;
  return out;
}

// Restituisce un oggetto con i soli campi trovati, oppure null se il file non è un JPEG leggibile.
export function leggiExif(buffer) {
  const v = new DataView(buffer);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xFFD8) return null;
  const out = {};
  let p = 2;
  while (p + 4 <= v.byteLength) {
    if (v.getUint8(p) !== 0xFF) break;
    const marcatore = v.getUint8(p + 1);
    if (marcatore === 0xD8 || (marcatore >= 0xD0 && marcatore <= 0xD7)) { p += 2; continue; }
    const lung = v.getUint16(p + 2);
    if (lung < 2) break;
    if (marcatore === 0xE1 && !out._exif && p + 10 <= v.byteLength && v.getUint32(p + 4) === 0x45786966 && v.getUint16(p + 8) === 0) {
      const base = p + 10;
      if (base + 8 <= v.byteLength) {
        const ordine = v.getUint16(base), le = ordine === 0x4949;
        if ((le || ordine === 0x4D4D) && v.getUint16(base + 2, le) === 42) {
          out._exif = true;
          const ifd0 = leggiIfd(v, base, v.getUint32(base + 4, le), le);
          const exif = leggiIfd(v, base, ifd0.get(0x8769) || 0, le);
          campiScatto(ifd0, exif, out);
        }
      }
    } else if ((marcatore >= 0xC0 && marcatore <= 0xC3) || (marcatore >= 0xC5 && marcatore <= 0xC7) || (marcatore >= 0xC9 && marcatore <= 0xCB) || (marcatore >= 0xCD && marcatore <= 0xCF)) {
      if (p + 9 <= v.byteLength) { out.altezza = v.getUint16(p + 5); out.larghezza = v.getUint16(p + 7); }
      break;                                    // dopo le dimensioni non serve altro
    } else if (marcatore === 0xDA) break;       // inizio dei dati dell'immagine
    p += 2 + lung;
  }
  delete out._exif;
  // Orientamenti da 5 a 8: l'immagine va vista ruotata di 90°.
  if (out.larghezza && out.orientamento >= 5 && out.orientamento <= 8) [out.larghezza, out.altezza] = [out.altezza, out.larghezza];
  return out;
}

// Una riga per la didascalia e per il pannello: «50 mm · f/8 · 1/250 s · ISO 100».
export function rigaScatto(e) {
  if (!e) return '';
  const p = [];
  if (e.focale) p.push(String(e.focale).replace('.', ',') + ' mm');
  if (e.diaframma) p.push('f/' + String(e.diaframma).replace('.', ','));
  if (e.tempoTesto) p.push(e.tempoTesto);
  if (e.iso) p.push('ISO ' + e.iso);
  return p.join(' · ');
}
