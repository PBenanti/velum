// L'ordine e lo scarto: composizione dell'edizione in PDF.
// Monta in una sola pagina copertina, colophon, indice, capitoli ed elenco delle tavole; le linee le traccia lo stesso
// motore di Velum. Il PDF lo produce strumenti/libro.py, che apre questa pagina e la stampa.
import { genera, guidaPredefinita, tracciato, TIPI } from './overlays.js';
import { VERSIONE } from './versione.js';

const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nomeGuida = id => { const t = TIPI.find(x => x.id === id); return t ? (t.breve || t.nome) : id; };
const json = async p => (await fetch(p)).json();
const pagine = new URLSearchParams(location.search).get('pagine'); // «04:61,05:70…», seconda passata
const numeri = Object.fromEntries((pagine || '').split(',').filter(Boolean).map(v => v.split(':')));
const cartella = new URLSearchParams(location.search).get('tavole') || 'guida/';
const ORD = ['prima', 'seconda', 'terza', 'quarta', 'quinta'];

function linee(id, w, h) { const e = genera({ ...guidaPredefinita(id, '#000'), passi: null }, { x: 0, y: 0, w, h }); return tracciato(e.prim); }

function costruzione(fig) {
  const guide = fig.dataset.guide.split(','), r = parseFloat(fig.dataset.rapporto) || 1.5, w = 900, h = Math.round(900 / r);
  fig.innerHTML = `<svg viewBox="-2 -2 ${w + 4} ${h + 4}"><rect class="campo" x="0" y="0" width="${w}" height="${h}"/>${guide.map((id, i) => `<path class="g${i ? ' b' : ''}" d="${linee(id, w, h)}"/>`).join('')}</svg>
    <figcaption>${esc(fig.dataset.didascalia || '')}${guide.length > 1 ? ` In rosso ${esc(nomeGuida(guide[0]).toLowerCase())}, in blu ${esc(nomeGuida(guide[1]).toLowerCase())}.` : ''}</figcaption>`;
}
function tavola(fig, immagini, viste) {
  const id = fig.dataset.foto, m = immagini[id] || {}, guide = (fig.dataset.guide || '').split(',').filter(Boolean), g = guide[0];
  const lettura = fig.querySelector('.lettura'), testo = lettura ? lettura.outerHTML : '';
  if (!m.file) { fig.remove(); return; }
  viste.add(id);
  const w = m.w || 1500, h = m.h || 1000, alto = h > w * 1.02, src = cartella + m.file;
  const sopra = g ? `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path class="alone" d="${linee(g, w, h)}"/><path class="g" d="${linee(g, w, h)}"/></svg>` : '';
  // Le orizzontali si impilano, strette quanto serve perché la coppia stia in una pagina; le verticali si affiancano.
  const largh = alto ? 100 : Math.min(100, Math.round(100 * (72 * w / h) / 131));
  fig.innerHTML = `<div class="coppia ${alto ? 'fianco' : 'pila'}" style="--l:${largh}%"><div class="riq"><img src="${src}" alt=""></div><div class="riq"><img src="${src}" alt="">${sopra}</div></div>
    <figcaption><b>${esc(m.autore || '')}</b>, <cite>${esc(m.titolo || '')}</cite>${m.anno ? ', ' + esc(m.anno) : ''}. ${g ? `<span class="gd">${alto ? 'A destra' : 'Sotto'}: ${esc(nomeGuida(g).toLowerCase())}.</span>` : ''}</figcaption>${testo}`;
}

const copertina = () => `<section class="copertina">
  <svg viewBox="0 0 170 240" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="#e9e6de" stroke-opacity=".22" stroke-width=".25"><path d="M56.67 0V240M0 80H170M0 160H170"/></g><path d="M118 0L109 240" fill="none" stroke="#e6a05f" stroke-width=".45"/><circle cx="111.6" cy="160" r="1.5" fill="#e6a05f"/></svg>
  <div class="t"><h1>L'ordine<br>e <em>lo scarto</em></h1><div class="s">Guida alla composizione fotografica</div></div>
  <div class="b"><span>Paolo Benanti</span><span class="mp">Velum</span></div></section>`;

(async () => {
  const [indice, immagini] = await Promise.all([json('guida/indice.json'), json('guida/immagini.json')]);
  const cap = indice.parti.flatMap((p, i) => p.capitoli.map(c => ({ ...c, parte: p.nome, ip: i })));
  const corpi = await Promise.all(cap.map(c => fetch(`guida/${c.id}.html`).then(r => r.text())));
  const oggi = new Date().toLocaleDateString('it-IT', { year: 'numeric', month: 'long' });
  let h = copertina();
  h += `<section class="occhiello">L'ordine e lo scarto</section>`;
  h += `<section class="frontespizio"><h1>L'ordine<br>e <em>lo scarto</em></h1><div class="s">Guida alla composizione fotografica</div><div class="c">a cura di Paolo Benanti</div><div class="e mp">Velum · ${esc(oggi)}</div></section>`;
  h += `<section class="colophon">
    <p><b>L'ordine e lo scarto. Guida alla composizione fotografica.</b><br>Edizione in PDF della guida di Velum, versione ${esc(VERSIONE)}, ${esc(oggi)}.</p>
    <p>A cura di Paolo Benanti. I testi sono stati redatti con l'assistenza di Claude (Anthropic) e sottoposti a lettura critica con Gemini (Google); le decisioni su ogni rilievo e le verifiche a vista sulle immagini sono documentate nei registri di lavorazione.</p>
    <p>Le linee sovrapposte alle tavole sono tracciate dallo stesso motore dell'app, e corrispondono a ciò che Velum mostra sulla stessa immagine.</p>
    <p><b>Immagini.</b> Le opere di pubblico dominio provengono da Wikimedia Commons e dalle collezioni indicate nell'elenco delle tavole. Le fotografie protette sono riprodotte a scopo didattico; i diritti restano dei rispettivi titolari. In questa edizione le diciture di credito di quelle fotografie sono ancora provvisorie, e alcune tavole sono segnalate come tali nel testo.</p>
    <p><b>Carattere.</b> EB Garamond, di Georg Duffner e Octavio Pardo, distribuito con licenza SIL Open Font License 1.1.</p>
    <p><b>Formato.</b> 170 × 240 mm. Per la stampa su A4 scegliere «dimensioni effettive»; per la lettura a schermo, la vista a pagina singola.</p>
    <p>Contatti: info@paolobenanti.com</p></section>`;
  h += `<section class="indice"><h2>Indice</h2><ol><li class="fuori"><span>Come leggere questa guida</span><span class="p">${numeri.pre || ''}</span></li></ol>`
    + indice.parti.map((p, i) => `<h3 class="mp">Parte ${ORD[i]} · ${esc(p.nome)}</h3><ol>${p.capitoli.map(c => `<li><span class="n">${c.n}</span><span>${esc(c.titolo)}</span><span class="p">${numeri[c.id] || ''}</span></li>`).join('')}</ol>`).join('')
    + `<ol style="margin-top:6.5mm"><li class="fuori"><span>Elenco delle tavole</span><span class="p">${numeri.tav || ''}</span></li></ol></section>`;
  h += `<section class="premessa" data-segno="pre"><h2>Come leggere questa guida</h2>
    <p>Le regole di composizione non sono leggi ma descrizioni di abitudini dello sguardo. Si imparano per vedere che cosa fa una fotografia, e si rompono con cognizione quando lo squilibrio dice più dell'equilibrio. Questa guida le espone in cinque parti: come si guarda un'immagine, le regole dell'armonia, le loro rotture deliberate, la storia di chi le ha scritte e di chi le ha contestate, e il loro uso nei generi.</p>
    <p>Ogni regola è accompagnata da una figura geometrica e da una o più tavole. Le tavole mostrano due volte la stessa immagine, senza linee e con la guida sovrapposta, e sono seguite da un commento che dice che cosa della regola torna nell'immagine e che cosa no. Il secondo punto conta quanto il primo: una linea che passa vicino a un elemento non prova che l'autore l'abbia cercata.</p>
    <p>La guida è nata per essere letta accanto a Velum, l'app che sovrappone le stesse guide alle proprie fotografie. Nell'app ogni tavola offre più guide fra cui scegliere, e le figure si costruiscono un passo alla volta; in questa edizione su carta ne compare una per tavola, la più pertinente. I riquadri «Prova in Velum», alla fine di ogni capitolo, propongono un esercizio da fare con le proprie immagini.</p></section>`;
  let parte = -1;
  cap.forEach((c, k) => {
    if (c.ip !== parte) { parte = c.ip; h += `<section class="apertura-parte"><div class="o mp">Parte ${ORD[parte]}</div><h2>${esc(c.parte)}</h2><ul>${cap.filter(x => x.ip === parte).map(x => `<li>${x.n}. ${esc(x.titolo)}</li>`).join('')}</ul></section>`; }
    h += `<section class="capitolo" data-segno="${c.id}"><header class="testa"><div class="o mp">Capitolo ${c.n}</div><span class="num" aria-hidden="true">${c.n}</span><h2>${esc(c.titolo)}</h2><p class="som">${esc(c.sommario)}</p></header><article class="testo">${corpi[k]}</article></section>`;
  });
  h += `<section class="elenco" data-segno="tav"><h2>Elenco delle tavole</h2><ol id="elenco"></ol></section>`;
  const radice = document.getElementById('libro'); radice.innerHTML = h;
  const viste = new Set();
  for (const f of radice.querySelectorAll('figure.costruzione')) costruzione(f);
  for (const f of radice.querySelectorAll('figure.tavola')) tavola(f, immagini, viste);
  document.getElementById('elenco').innerHTML = [...viste].map(id => immagini[id]).sort((a, b) => a.autore.split(' ').pop().localeCompare(b.autore.split(' ').pop(), 'it'))
    .map(m => `<li><b>${esc(m.autore)}</b>, <cite>${esc(m.titolo)}</cite>, ${esc(m.anno)}.<br><span>${esc(m.fonte)}. ${esc(m.diritti)}.</span></li>`).join('');
  await Promise.all([...document.images].map(i => i.decode().catch(() => {})));
  await document.fonts.ready;
  document.documentElement.dataset.pronto = '1';
})();
