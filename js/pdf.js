// Scrittura minima di un PDF fatto di pagine-immagine (JPEG). Modulo puro, verificato da tests/pdf.test.mjs.
// pagine: [{ jpeg: Uint8Array, w, h, larghezza, altezza }] con w, h in pixel e larghezza, altezza della pagina in punti (1/72 di pollice).

function testoPdf(s) {      // stringa in UTF-16BE esadecimale: regge accenti e virgolette
  let h = 'FEFF';
  for (const c of String(s)) { const n = c.codePointAt(0); if (n > 0xFFFF) { const v = n - 0x10000; h += (0xD800 + (v >> 10)).toString(16).toUpperCase().padStart(4, '0') + (0xDC00 + (v & 0x3FF)).toString(16).toUpperCase().padStart(4, '0'); } else h += n.toString(16).toUpperCase().padStart(4, '0'); }
  return `<${h}>`;
}

export function creaPdf(pagine, { titolo = '', autore = '', data = new Date() } = {}) {
  const enc = new TextEncoder(), pezzi = [], posizioni = [];
  let lung = 0;
  const metti = b => { const u = typeof b === 'string' ? enc.encode(b) : b; pezzi.push(u); lung += u.length; };
  const oggetto = (n, corpo, flusso) => {
    posizioni[n] = lung;
    metti(`${n} 0 obj\n${corpo}\n`);
    if (flusso) { metti('stream\n'); metti(flusso); metti('\nendstream\n'); }
    metti('endobj\n');
  };
  metti('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
  // 1 catalogo, 2 elenco pagine, 3 informazioni; poi tre oggetti per pagina: pagina, contenuto, immagine.
  const n = pagine.length, idPagina = i => 4 + i * 3;
  oggetto(1, '<< /Type /Catalog /Pages 2 0 R >>');
  oggetto(2, `<< /Type /Pages /Count ${n} /Kids [${pagine.map((_, i) => `${idPagina(i)} 0 R`).join(' ')}] >>`);
  const p2 = v => String(v).padStart(2, '0'), d = data;
  oggetto(3, `<< /Title ${testoPdf(titolo)} /Author ${testoPdf(autore)} /Producer ${testoPdf('Velum')} /CreationDate (D:${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}${p2(d.getUTCSeconds())}Z) >>`);
  pagine.forEach((p, i) => {
    const id = idPagina(i), L = Math.round(p.larghezza * 100) / 100, A = Math.round(p.altezza * 100) / 100;
    const contenuto = enc.encode(`q ${L} 0 0 ${A} 0 0 cm /Im0 Do Q`);
    oggetto(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${L} ${A}] /Resources << /XObject << /Im0 ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`);
    oggetto(id + 1, `<< /Length ${contenuto.length} >>`, contenuto);
    oggetto(id + 2, `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg);
  });
  const totale = 3 + n * 3, inizioTabella = lung;
  metti(`xref\n0 ${totale + 1}\n0000000000 65535 f \n`);
  for (let k = 1; k <= totale; k++) metti(String(posizioni[k]).padStart(10, '0') + ' 00000 n \n');
  metti(`trailer\n<< /Size ${totale + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${inizioTabella}\n%%EOF\n`);
  const out = new Uint8Array(lung); let o = 0;
  for (const u of pezzi) { out.set(u, o); o += u.length; }
  return out;
}
