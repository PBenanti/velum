// L'ordine e lo scarto: lettore della guida alla composizione.
// I capitoli sono frammenti HTML in guida/; le linee delle tavole le traccia lo stesso motore di Velum (overlays.js),
// così ciò che si legge qui è ciò che si ottiene nell'app.
import { genera, guidaPredefinita, tracciato, TIPI } from './overlays.js';

const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nomeGuida = id => { const t = TIPI.find(x => x.id === id); return t ? (t.breve || t.nome) : id; };
let indice = null, immagini = {}, capitoli = [];

async function json(percorso) { const r = await fetch(percorso); if (!r.ok) throw new Error(percorso); return r.json(); }

// ---------- Fondo: lettura o aula ----------
function fondo(nome) {
  if (nome === 'aula') document.documentElement.dataset.fondo = 'aula'; else delete document.documentElement.dataset.fondo;
  $('btn-fondo').textContent = nome === 'aula' ? 'Fondo da lettura' : 'Fondo da aula';
  try { localStorage.setItem('velum.guida.fondo', nome); } catch { /* facoltativo */ }
}
$('btn-fondo').addEventListener('click', () => fondo(document.documentElement.dataset.fondo === 'aula' ? 'lettura' : 'aula'));
$('btn-stampa').addEventListener('click', () => window.print());
try { fondo(localStorage.getItem('velum.guida.fondo') || 'lettura'); } catch { fondo('lettura'); }

// ---------- Indice ----------
function vociIndice(corrente) {
  return `<ol><li><a href="#/tavole"><span class="n">❖</span><span>Atlante delle tavole</span></a></li></ol>` + indice.parti.map(p => `<h2>${esc(p.nome)}</h2><ol>${p.capitoli.map(c => `<li>${c.pronto
    ? `<a href="#/${c.id}"${c.id === corrente ? ' aria-current="page"' : ''}><span class="n">${c.n}</span><span>${esc(c.titolo)}</span></a>`
    : `<span class="inarrivo"><span class="n">${c.n}</span><span>${esc(c.titolo)}</span></span>`}</li>`).join('')}</ol>`).join('');
}
function chiudiIndice() { $('indice').hidden = true; $('btn-indice').setAttribute('aria-expanded', 'false'); }
$('btn-indice').addEventListener('click', () => { const i = $('indice'); i.hidden = !i.hidden; $('btn-indice').setAttribute('aria-expanded', String(!i.hidden)); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') chiudiIndice(); });
document.addEventListener('click', e => { if (!$('indice').hidden && !e.target.closest('#indice, #btn-indice')) chiudiIndice(); });

// ---------- Tavole ----------
// Tracciato di una guida sul rettangolo w × h, con il numero di passi indicato (null = tutta).
function linee(id, w, h, passi = null) {
  const g = { ...guidaPredefinita(id, '#000'), passi };
  const e = genera(g, { x: 0, y: 0, w, h });
  return { d: tracciato(e.prim), passi: e.passi };
}
// Figura di sola geometria: il rettangolo e la guida, da montare un passo alla volta quando serve.
function costruzione(fig) {
  const guide = fig.dataset.guide.split(','), r = parseFloat(fig.dataset.rapporto) || 1.5, w = 900, h = Math.round(900 / r);
  const aPassi = fig.dataset.passi !== undefined && guide.length === 1;
  let mostrati = aPassi ? +fig.dataset.passi : null;
  const disegna = () => {
    const parti = guide.map((id, i) => ({ id, i, ...linee(id, w, h, i === 0 ? mostrati : null) }));
    const ps = parti[0].passi, tutta = !aPassi || !ps || mostrati === null || mostrati >= ps.totale;
    fig.innerHTML = `<div class="quadro"><svg viewBox="-2 -2 ${w + 4} ${h + 4}" role="img" aria-label="${esc(guide.map(nomeGuida).join(' e '))}"><rect class="campo" x="0" y="0" width="${w}" height="${h}"/>${parti.map(p => `<path class="g${p.i ? ' b' : ''}" d="${p.d}"/>`).join('')}</svg></div>
      ${aPassi && ps && ps.totale > 1 ? `<div class="comandi"><button type="button" data-p="-1"${mostrati === 0 ? ' disabled' : ''}>Passo indietro</button><button type="button" data-p="1"${tutta ? ' disabled' : ''}>Passo avanti</button><button type="button" data-p="0"${tutta ? ' disabled' : ''}>Tutta</button><span class="passo" role="status">${tutta ? `Guida intera, ${ps.totale} passi` : mostrati === 0 ? 'Pronta a cominciare' : `Passo ${mostrati} di ${ps.totale}: ${esc(ps.nomi[mostrati - 1] || '')}`}</span></div>` : ''}
      ${guide.length > 1 ? `<div class="comandi">${guide.map((id, i) => `<span class="chiave"><i class="${i ? 'b' : ''}"></i>${esc(nomeGuida(id))}</span>`).join('')}</div>` : ''}
      <figcaption>${esc(fig.dataset.didascalia || '')}</figcaption>`;
    for (const b of fig.querySelectorAll('[data-p]')) b.addEventListener('click', () => {
      const d = +b.dataset.p, tot = ps.totale, ora = mostrati === null ? tot : mostrati;
      mostrati = d === 0 ? null : Math.max(0, Math.min(tot, ora + d)); if (mostrati !== null && mostrati >= tot) mostrati = null;
      disegna(); const n = fig.querySelector(`[data-p="${d}"]:not(:disabled)`) || fig.querySelector('[data-p]:not(:disabled)'); if (n) n.focus();
    });
  };
  disegna();
}
// Tavola con una fotografia: l'originale, e la stessa immagine con le linee di una guida.
function tavola(fig) {
  if ((immagini[fig.dataset.foto] || {}).verticale) fig.classList.add('stretta');
  const m = immagini[fig.dataset.foto] || {}, guide = (fig.dataset.guide || '').split(',').filter(Boolean);
  if (fig._lettura === undefined) { const l = fig.querySelector('.lettura'); fig._lettura = l ? l.outerHTML : ''; }
  const lettura = fig._lettura;
  const dida = `<figcaption><b>${esc(m.autore || '')}</b>, <cite>${esc(m.titolo || '')}</cite>${m.anno ? ', ' + esc(m.anno) : ''}.<span class="segnatura">${m.pagina ? `<a href="${esc(m.pagina)}" target="_blank" rel="noopener">${esc(m.fonte || '')}</a>` : esc(m.fonte || '')} · ${esc(m.diritti || '')}</span></figcaption>${lettura}`;
  if (!m.file) {
    fig.innerHTML = `<div class="quadro"><div class="attesa"><div><b>${esc(m.titolo || 'Tavola')}</b><span>Tavola in preparazione: l'immagine va scaricata dalla fonte e verificata. Qui comparirà con le guide ${esc(guide.map(nomeGuida).join(', '))}.</span></div></div></div>${dida}`;
    return;
  }
  let scelta = 'originale';
  const img = new Image(); img.alt = `${m.autore}, ${m.titolo}`; img.decoding = 'async'; img.src = 'guida/' + m.file;
  const disegna = () => {
    const w = img.naturalWidth || 1500, h = img.naturalHeight || 1000;
    const sopra = scelta === 'originale' ? '' : (() => { const d = linee(scelta, w, h).d; return `<svg class="sopra" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path class="alone" d="${d}"/><path class="g" d="${d}"/></svg>`; })();
    fig.innerHTML = `<div class="quadro"></div><div class="comandi" role="group" aria-label="Che cosa mostrare"><button type="button" data-v="originale" aria-pressed="${scelta === 'originale'}">Originale</button>${guide.map(id => `<button type="button" data-v="${id}" aria-pressed="${scelta === id}">${esc(nomeGuida(id))}</button>`).join('')}</div>${dida}`;
    const q = fig.querySelector('.quadro'); q.append(img); q.insertAdjacentHTML('beforeend', sopra);
    for (const b of fig.querySelectorAll('[data-v]')) b.addEventListener('click', () => { scelta = b.dataset.v; disegna(); fig.querySelector(`[data-v="${scelta}"]`).focus(); });
  };
  img.addEventListener('load', disegna); img.addEventListener('error', () => { m.file = null; tavola(fig); });
}

// ---------- Pagine ----------
// Atlante: tutte le fotografie già montate, ciascuna con le guide che il suo capitolo userà.
function atlante() {
  const voci = Object.entries(immagini).filter(([, m]) => m.file);
  document.title = `Atlante delle tavole · ${indice.titolo}`;
  $('contenuto').innerHTML = `<header class="apertura"><p class="parte">Tavole</p><h1>Atlante delle tavole</h1><p class="sommario">Le ${voci.length} fotografie già montate, in attesa dei capitoli che le commentano. Sotto ciascuna, le guide da sovrapporre.</p></header>`
    + voci.map(([id, m]) => `<figure class="tavola${m.verticale ? ' stretta' : ''}" data-foto="${id}" data-guide="${(m.guide || ['terzi']).join(',')}"></figure>`).join('');
  for (const f of $('contenuto').querySelectorAll('figure.tavola')) tavola(f);
  $('cap-prec').hidden = $('cap-succ').hidden = true; $('indice').innerHTML = vociIndice('');
}
function frontespizio() {
  document.title = `${indice.titolo} · ${indice.sottotitolo}`;
  $('contenuto').innerHTML = `<header class="frontespizio"><h1>L'ordine<br>e <em>lo scarto</em></h1><p class="sotto">${esc(indice.sottotitolo)}</p>
    <p class="tesi">Le regole di composizione non sono leggi ma descrizioni di abitudini dello sguardo. Si imparano per vedere che cosa fa una fotografia, e si rompono con cognizione quando lo squilibrio dice più dell'equilibrio.</p>
    <p class="scarica"><a href="guida/L-ordine-e-lo-scarto.pdf" download>Scarica la guida in PDF</a><span>150 pagine in formato libro, 11 MB · per la stampa e per la lettura senza rete</span></p></header>
    <section class="sommario-generale"><ol><li><span class="n">❖</span><span><a href="#/tavole">Atlante delle tavole</a><small>Le fotografie già montate, con le guide da sovrapporre.</small></span></li></ol>${indice.parti.map(p => `<h2>${esc(p.nome)}</h2><ol>${p.capitoli.map(c => `<li><span class="n">${c.n}</span><span>${c.pronto ? `<a href="#/${c.id}">${esc(c.titolo)}</a>` : `<span class="inarrivo">${esc(c.titolo)}</span><span class="stato">in preparazione</span>`}<small>${esc(c.sommario)}</small></span></li>`).join('')}</ol>`).join('')}</section>`;
  $('cap-prec').hidden = $('cap-succ').hidden = true; $('indice').innerHTML = vociIndice('');
}
async function capitolo(id) {
  const i = capitoli.findIndex(c => c.id === id), c = capitoli[i];
  if (!c || !c.pronto) { frontespizio(); return; }
  let corpo = '';
  try { const r = await fetch(`guida/${c.id}.html`); if (!r.ok) throw new Error(); corpo = await r.text(); } catch { corpo = '<p>Non riesco a caricare questo capitolo.</p>'; }
  document.title = `${c.n}. ${c.titolo} · ${indice.titolo}`;
  $('contenuto').innerHTML = `<header class="apertura"><p class="parte">${esc(c.parte)}</p><span class="numero" aria-hidden="true">${c.n}</span><h1>${esc(c.titolo)}</h1><p class="sommario">${esc(c.sommario)}</p></header><article class="testo">${corpo}</article>`;
  for (const f of $('contenuto').querySelectorAll('figure.costruzione')) costruzione(f);
  for (const f of $('contenuto').querySelectorAll('figure.tavola')) tavola(f);
  const vicino = (da, passo) => { for (let k = da + passo; k >= 0 && k < capitoli.length; k += passo) if (capitoli[k].pronto) return capitoli[k]; return null; };
  const prec = vicino(i, -1), succ = vicino(i, 1);
  $('cap-prec').hidden = !prec; if (prec) { $('cap-prec').href = '#/' + prec.id; $('cap-prec').innerHTML = `Capitolo precedente<b>${esc(prec.titolo)}</b>`; }
  $('cap-succ').hidden = !succ; if (succ) { $('cap-succ').href = '#/' + succ.id; $('cap-succ').innerHTML = `Capitolo successivo<b>${esc(succ.titolo)}</b>`; }
  $('indice').innerHTML = vociIndice(id);
}
function vai() {
  chiudiIndice();
  const id = (location.hash.match(/^#\/(\w+)/) || [])[1];
  (id === 'tavole' ? Promise.resolve(atlante()) : id ? capitolo(id) : Promise.resolve(frontespizio())).then(() => { window.scrollTo(0, 0); });
}
window.addEventListener('hashchange', vai);

(async () => {
  try {
    [indice, immagini] = await Promise.all([json('guida/indice.json'), json('guida/immagini.json')]);
    capitoli = indice.parti.flatMap(p => p.capitoli.map(c => ({ ...c, parte: p.nome })));
    vai();
  } catch { $('contenuto').innerHTML = '<p style="max-width:60ch;margin:20vh auto">Non riesco a caricare la guida. Controlla la connessione e ricarica la pagina.</p>'; }
})();
