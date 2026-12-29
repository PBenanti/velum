// Cerca su Wikimedia Commons i candidati per le tavole di pubblico dominio della guida e li scarica in candidati/.
// Gira in una GitHub Action: l'esito va sul ramo «candidati», dove si guarda e si sceglie prima di montare.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const UA = { 'User-Agent': 'VelumGuida/1.0 (https://github.com/PBenanti/velum; info@paolobenanti.com)' };
const r = JSON.parse(await readFile('strumenti/tavole-richieste.json', 'utf8'));
const testo = v => String(v || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 300);
const pausa = ms => new Promise(f => setTimeout(f, ms));
await mkdir('candidati', { recursive: true });
const esito = [];
for (const voce of r.voci) {
  const u = new URL('https://commons.wikimedia.org/w/api.php');
  u.search = new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrsearch: voce.cerca + ' filetype:bitmap', gsrnamespace: '6', gsrlimit: String(r.candidati),
    prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: String(r.larghezza) });
  const riga = { id: voce.id, cerca: voce.cerca, candidati: [] };
  try {
    let j = await (await fetch(u, { headers: UA })).json();
    for (let k = 0; k < 5 && j.error?.code === 'cirrussearch-too-busy-error'; k++) { await pausa(8000); j = await (await fetch(u, { headers: UA })).json(); }
    if (!j.query) { // nessun esito: si riprova senza il filtro sul tipo di file, e si annota che cosa ha risposto il servizio
      riga.nota = JSON.stringify(j).slice(0, 300); await pausa(1500);
      u.searchParams.set('gsrsearch', voce.cerca); j = await (await fetch(u, { headers: UA })).json();
      if (!j.query) riga.nota2 = JSON.stringify(j).slice(0, 300);
    }
    const pagine = Object.values(j.query?.pages || {}).filter(p => /\.(jpe?g|png|tiff?)$/i.test(p.title)).sort((a, b) => a.index - b.index);
    let n = 0;
    for (const p of pagine) {
      const i = p.imageinfo?.[0]; if (!i) continue; n++;
      const m = i.extmetadata || {}, file = `candidati/${voce.id}-${n}.jpg`;
      const c = { n, file, titolo: p.title, pagina: i.descriptionurl, larghezza: i.width, altezza: i.height, autore: testo(m.Artist?.value), data: testo(m.DateTimeOriginal?.value),
        licenza: testo(m.LicenseShortName?.value), uso: testo(m.UsageTerms?.value), credito: testo(m.Credit?.value), descrizione: testo(m.ImageDescription?.value) };
      try { const f = await fetch(i.thumburl || i.url, { headers: UA }); if (!f.ok) throw new Error('HTTP ' + f.status); await writeFile(file, Buffer.from(await f.arrayBuffer())); }
      catch (e) { c.errore = String(e.message || e); }
      riga.candidati.push(c); await pausa(400);
    }
  } catch (e) { riga.errore = String(e.message || e); }
  esito.push(riga); console.log(voce.id, riga.candidati.length, riga.errore || '');
  await pausa(600);
}
await writeFile('candidati/esito.json', JSON.stringify(esito, null, 1));
