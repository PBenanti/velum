// Geometria delle guide di composizione. Modulo puro: nessun accesso al DOM,
// così le coordinate si verificano con test automatici (tests/overlays.test.mjs).
//
// genera(guida, riquadro) restituisce { prim, degenere, interno } dove prim è un elenco di
// primitive in pixel dello schermo:
//   { t: 'l', x1, y1, x2, y2 }                  segmento
//   { t: 'a', x1, y1, x2, y2, rx, ry, sweep }   arco d'ellisse (come il comando A di SVG)
//   { t: 'r', x, y, w, h }                      rettangolo
//   { t: 'x', x, y, testo }                     etichetta

export const PHI = (1 + Math.sqrt(5)) / 2;

export const RADICI = {
  'radice2': { nome: '√2', r: Math.SQRT2, n: 2 },
  'radice3': { nome: '√3', r: Math.sqrt(3), n: 3 },
  'radice4': { nome: '√4 (2:1)', r: 2, n: 4 },
  'radice5': { nome: '√5', r: Math.sqrt(5), n: 5 },
  'phi': { nome: 'φ (aureo)', r: PHI, n: 0 },
};

export const FORMATI = {
  '1:1': 1, '5:4': 5 / 4, '4:3': 4 / 3, '√2': Math.SQRT2, '3:2': 3 / 2, '16:9': 16 / 9, '2,39:1': 2.39,
};

// orient: 'flip' = ribaltamenti significativi; 'otto' = anche la rotazione di 90°; null = simmetrica.
// vera: la guida ha una proporzione propria e può essere iscritta invece che adattata.
export const TIPI = [
  { id: 'terzi', nome: 'Terzi', famiglia: 'Griglie' },
  { id: 'phi', nome: 'Griglia phi', famiglia: 'Griglie' },
  { id: 'quinti', nome: 'Quinti', famiglia: 'Griglie' },
  { id: 'griglia', nome: 'Griglia libera', famiglia: 'Griglie' },
  { id: 'centro', nome: 'Centro e assi', famiglia: 'Griglie' },
  { id: 'diagonali', nome: 'Diagonali', famiglia: 'Diagonali', orient: 'flip' },
  { id: 'metodo-diagonale', nome: 'Metodo diagonale', breve: 'Metodo diag.', famiglia: 'Diagonali' },
  { id: 'triangoli', nome: 'Triangoli aurei', breve: 'Triangoli', famiglia: 'Diagonali', orient: 'flip' },
  { id: 'spirale', nome: 'Spirale aurea', famiglia: 'Aurea', orient: 'otto', vera: true },
  { id: 'aurei', nome: 'Rettangoli aurei', breve: 'Rett. aurei', famiglia: 'Aurea', orient: 'otto', vera: true },
  { id: 'armatura', nome: 'Armatura armonica', breve: 'Armatura', famiglia: 'Armature' },
  { id: 'simmetria', nome: 'Simmetria dinamica', breve: 'Simmetria din.', famiglia: 'Armature' },
  { id: 'radice', nome: 'Rettangoli radice', breve: 'Rett. radice', famiglia: 'Armature', orient: 'otto', vera: true },
  { id: 'rabatment', nome: 'Ribaltamento del quadrato', breve: 'Ribaltamento', famiglia: 'Armature', orient: 'flip' },
  { id: 'fuga', nome: 'Punto di fuga', famiglia: 'Prospettiva', interattiva: true },
  { id: 'orizzonte', nome: 'Orizzonte e livella', breve: 'Orizzonte', famiglia: 'Prospettiva', interattiva: true },
  { id: 'linee', nome: 'Linee libere', famiglia: 'Prospettiva', interattiva: true },
  { id: 'formati', nome: 'Formati sovrapposti', breve: 'Formati', famiglia: 'Formati' },
  { id: 'immagine', nome: 'Guida importata', breve: 'Importata', famiglia: 'Importate', orient: 'flip', vera: true, importata: true },
];
export const tipo = id => TIPI.find(t => t.id === id);

export function guidaPredefinita(id, colore = '#ffffff') {
  return {
    tipo: id, colore, opacita: 0.9, spessore: 1.5,
    ribaltaO: false, ribaltaV: false, ruota: false, vera: false,
    righe: 4, colonne: 6,                 // griglia libera
    assi: 'entrambi',                     // centro: entrambi | verticale | orizzontale
    una: false,                           // diagonali: una sola
    rombo: false, mediane: false,         // armatura armonica: linee aggiuntive
    estesa: false,                        // simmetria dinamica: griglia estesa
    radice: 'radice2',                    // rettangoli radice
    lato: 'entrambi',                     // rabatment: entrambi | inizio | fine
    formati: ['1:1', '4:3', '16:9'],      // formati sovrapposti
    // Guide interattive: coordinate normalizzate sul riquadro (0..1).
    punti: [{ x: 0.5, y: 0.45 }], raggi: 12,   // punto di fuga
    quota: 0.5, inclinazione: 0,              // orizzonte e livella
    segmenti: [],                             // linee libere
    immagine: '', rapporto: 0,                // guida importata: quale disegno, e la sua proporzione
    passi: null,                              // costruzione passo per passo: null = tutta, altrimenti quanti passi mostrare
  };
}

const L = (x1, y1, x2, y2) => ({ t: 'l', x1, y1, x2, y2 });

// Piede della perpendicolare dal punto P alla retta AB.
export function piede(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy);
  return [ax + t * dx, ay + t * dy];
}
// Punto in cui la semiretta da P in direzione D esce dal rettangolo [0,w] x [0,h].
function finoAlBordo(px, py, dx, dy, w, h) {
  let t = Infinity;
  if (dx > 0) t = Math.min(t, (w - px) / dx); else if (dx < 0) t = Math.min(t, -px / dx);
  if (dy > 0) t = Math.min(t, (h - py) / dy); else if (dy < 0) t = Math.min(t, -py / dy);
  return [px + t * dx, py + t * dy];
}
const quasi = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));

// ---------- Guide definite in pixel sul riquadro (0,0)-(w,h) ----------

function frazioni(w, h, fx, fy) {
  return [...fx.map(f => L(w * f, 0, w * f, h)), ...fy.map(f => L(0, h * f, w, h * f))];
}

function gTriangoli(w, h) {
  // Diagonale dal basso a sinistra all'alto a destra, più le perpendicolari dagli altri due angoli.
  const [ax, ay] = piede(0, 0, 0, h, w, 0), [bx, by] = piede(w, h, 0, h, w, 0);
  return { prim: [L(0, h, w, 0), L(0, 0, ax, ay), L(w, h, bx, by)], degenere: quasi(w, h) };
}

export function occhi(w, h) {
  // Incontro di ogni diagonale con la reciproca condotta dall'angolo opposto.
  const ex = w * h * h / (w * w + h * h), ey = h * w * w / (w * w + h * h);
  return { x: [ex, w - ex], y: [h - ey, ey] };
}
function gSimmetria(w, h, g = {}) {
  const p = [L(0, 0, w, h), L(0, h, w, 0)];
  // Reciproche: da ogni angolo, perpendicolari alla diagonale che non vi passa.
  const rec = [[0, 0, h, w], [w, 0, -h, w], [0, h, h, -w], [w, h, -h, -w]];
  for (const [x, y, dx, dy] of rec) { const [qx, qy] = finoAlBordo(x, y, dx, dy, w, h); p.push(L(x, y, qx, qy)); }
  const o = occhi(w, h);
  for (const x of o.x) p.push(L(x, 0, x, h));
  for (const y of o.y) p.push(L(0, y, w, y));
  if (g.estesa && !quasi(w, h)) {
    // Griglia estesa: i lati dei rettangoli reciproci (dove le reciproche toccano il bordo),
    // le parallele ai lati lunghi per i punti in cui quei lati incontrano le diagonali, e le mediane.
    if (w > h) {
      const s = h * h / w, t = h * s / w;
      p.push(L(s, 0, s, h), L(w - s, 0, w - s, h), L(0, t, w, t), L(0, h - t, w, h - t));
    } else {
      const s = w * w / h, t = w * s / h;
      p.push(L(0, s, w, s), L(0, h - s, w, h - s), L(t, 0, t, h), L(w - t, 0, w - t, h));
    }
    p.push(L(w / 2, 0, w / 2, h), L(0, h / 2, w, h / 2));
  }
  return { prim: p, degenere: quasi(w, h) };
}

function gMetodoDiagonale(w, h) {
  const m = Math.min(w, h);
  return { prim: [L(0, 0, m, m), L(w, 0, w - m, m), L(0, h, m, h - m), L(w, h, w - m, h - m)], degenere: quasi(w, h) };
}

function gArmatura(w, h, g) {
  const p = [L(0, 0, w, h), L(0, h, w, 0)];
  // Da ogni angolo ai punti medi dei due lati opposti.
  p.push(L(0, 0, w, h / 2), L(0, 0, w / 2, h), L(w, 0, 0, h / 2), L(w, 0, w / 2, h),
         L(0, h, w, h / 2), L(0, h, w / 2, 0), L(w, h, 0, h / 2), L(w, h, w / 2, 0));
  if (g.rombo) p.push(L(w / 2, 0, w, h / 2), L(w, h / 2, w / 2, h), L(w / 2, h, 0, h / 2), L(0, h / 2, w / 2, 0));
  if (g.mediane) p.push(L(w / 2, 0, w / 2, h), L(0, h / 2, w, h / 2));
  return { prim: p };
}

function gRabatment(w, h, g) {
  const p = [], orizz = w >= h, lato = Math.min(w, h);
  const inizio = g.lato !== 'fine', fine = g.lato !== 'inizio';
  if (orizz) { if (inizio) p.push(L(lato, 0, lato, h)); if (fine) p.push(L(w - lato, 0, w - lato, h)); }
  else { if (inizio) p.push(L(0, lato, w, lato)); if (fine) p.push(L(0, h - lato, w, h - lato)); }
  return { prim: p, degenere: quasi(w, h) };
}

function gFormati(w, h, g) {
  const p = [], verticale = h > w;
  for (const nome of g.formati) {
    let r = FORMATI[nome]; if (!r) continue;
    if (verticale) r = 1 / r;
    let rw = w, rh = w / r;
    if (rh > h) { rh = h; rw = h * r; }
    const x = (w - rw) / 2, y = (h - rh) / 2;
    p.push({ t: 'r', x, y, w: rw, h: rh }, { t: 'x', x: x + 6, y: y + 15, testo: nome });
  }
  return { prim: p };
}

// ---------- Guide interattive ----------
// Tratto della retta per P con direzione D che sta nel rettangolo [0,w] x [0,h], oppure null.
export function tagliaRetta(px, py, dx, dy, w, h) {
  let t0 = -Infinity, t1 = Infinity;
  for (const [p, d, max] of [[px, dx, w], [py, dy, h]]) {
    if (Math.abs(d) < 1e-12) { if (p < -1e-9 || p > max + 1e-9) return null; continue; }
    const a = -p / d, b = (max - p) / d;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
  }
  if (!(t1 > t0)) return null;
  return L(px + t0 * dx, py + t0 * dy, px + t1 * dx, py + t1 * dy);
}
const lim = (v, a, b) => Math.max(a, Math.min(b, Number.isFinite(+v) ? +v : a));

function gFuga(w, h, g) {
  const p = [], n = Math.round(lim(g.raggi, 2, 48));
  for (const q of (Array.isArray(g.punti) ? g.punti : []).slice(0, 3)) {
    const px = lim(q.x, -1, 2) * w, py = lim(q.y, -1, 2) * h;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * i / n, s = tagliaRetta(px, py, Math.cos(a), Math.sin(a), w, h);
      if (s) p.push(s);
    }
  }
  return { prim: p };
}
function gOrizzonte(w, h, g) {
  const a = lim(g.inclinazione, -45, 45), y = lim(g.quota, 0, 1) * h;
  const s = tagliaRetta(w / 2, y, Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180), w, h);
  const p = s ? [s] : [];
  if (Math.abs(a) >= 0.05) p.push({ t: 'x', x: Math.max(6, w - 58), y: Math.max(14, Math.min(h - 6, y - 8)), testo: a.toFixed(1).replace('.', ',').replace('-', '−') + '°' });
  return { prim: p };
}
function gLinee(w, h, g) {
  return { prim: (Array.isArray(g.segmenti) ? g.segmenti : []).slice(0, 60).map(s => L(lim(s.x1, 0, 1) * w, lim(s.y1, 0, 1) * h, lim(s.x2, 0, 1) * w, lim(s.y2, 0, 1) * h)) };
}

// Nodi a cui agganciare: estremi e incroci dei segmenti dati.
export function nodi(prim, massimo = 80) {
  const l = prim.filter(q => q.t === 'l').slice(0, massimo), out = [];
  for (const s of l) out.push([s.x1, s.y1], [s.x2, s.y2]);
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const a = l[i], b = l[j];
    const d = (a.x2 - a.x1) * (b.y2 - b.y1) - (a.y2 - a.y1) * (b.x2 - b.x1);
    if (Math.abs(d) < 1e-9) continue;
    const t = ((b.x1 - a.x1) * (b.y2 - b.y1) - (b.y1 - a.y1) * (b.x2 - b.x1)) / d;
    const u = ((b.x1 - a.x1) * (a.y2 - a.y1) - (b.y1 - a.y1) * (a.x2 - a.x1)) / d;
    if (t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) out.push([a.x1 + t * (a.x2 - a.x1), a.y1 + t * (a.y2 - a.y1)]);
  }
  return out;
}
// Il punto più vicino entro la soglia, oppure il punto stesso.
export function aggancia(x, y, punti, soglia) {
  let meglio = null, dm = soglia;
  for (const [px, py] of punti) { const d = Math.hypot(px - x, py - y); if (d <= dm) { dm = d; meglio = [px, py]; } }
  return meglio ? [meglio[0], meglio[1], true] : [x, y, false];
}

// ---------- Guide definite nello spazio unitario di un rettangolo orizzontale ----------
// u e v vanno da 0 a 1; il rettangolo di riferimento ha proporzione r (lato lungo orizzontale).

function uAurei(conArchi) {
  // Quadrati rotanti dentro un rettangolo aureo largo PHI e alto 1.
  const p = [];
  let x = 0, y = 0, w = PHI, h = 1;
  const U = v => v / PHI;
  const arco = (x1, y1, x2, y2, s) => { if (conArchi) p.push({ t: 'a', x1: U(x1), y1, x2: U(x2), y2, rx: U(s), ry: s, sweep: 1 }); };
  for (let i = 0; i < 9; i++) {
    const passo = i % 4;
    if (passo === 0) { const s = h; p.push(L(U(x + s), y, U(x + s), y + h)); arco(x, y + s, x + s, y, s); x += s; w -= s; }
    else if (passo === 1) { const s = w; p.push(L(U(x), y + s, U(x + w), y + s)); arco(x, y, x + s, y + s, s); y += s; h -= s; }
    else if (passo === 2) { const s = h; p.push(L(U(x + w - s), y, U(x + w - s), y + h)); arco(x + w, y, x + w - s, y + s, s); w -= s; }
    else { const s = w; p.push(L(U(x), y + h - s, U(x + w), y + h - s)); arco(x + s, y + h, x, y + h - s, s); h -= s; }
  }
  return p;
}

function uRadice(chiave) {
  const def = RADICI[chiave] || RADICI.radice2, q = 1 / (def.r * def.r);
  const p = [L(0, 0, 1, 1), L(0, 1, 1, 0)];
  // Reciproche: nel rettangolo vero sono perpendicolari alle diagonali.
  p.push(L(0, 0, q, 1), L(1, 0, 1 - q, 1), L(0, 1, q, 0), L(1, 1, 1 - q, 0));
  if (def.n) for (let k = 1; k < def.n; k++) p.push(L(k / def.n, 0, k / def.n, 1));
  else p.push(L(q, 0, q, 1), L(1 - q, 0, 1 - q, 1));
  return p;
}

// Porta le primitive unitarie in un rettangolo (ox, oy, tw, th), scambiando gli assi se serve.
function daUnita(prim, ox, oy, tw, th, scambia) {
  const P = (u, v) => scambia ? [ox + v * tw, oy + u * th] : [ox + u * tw, oy + v * th];
  return prim.map(q => {
    const [x1, y1] = P(q.x1, q.y1), [x2, y2] = P(q.x2, q.y2);
    if (q.t === 'l') return L(x1, y1, x2, y2);
    return scambia
      ? { t: 'a', x1, y1, x2, y2, rx: q.ry * tw, ry: q.rx * th, sweep: 1 - q.sweep }
      : { t: 'a', x1, y1, x2, y2, rx: q.rx * tw, ry: q.ry * th, sweep: q.sweep };
  });
}

function gUnitaria(w, h, g, prim, r) {
  // Il lato lungo della guida segue il lato lungo del riquadro; «ruota» lo scambia.
  const scambia = (h > w) !== !!g.ruota;
  let ox = 0, oy = 0, tw = w, th = h, interno = null;
  if (g.vera) {
    const rr = scambia ? 1 / r : r;
    tw = w; th = w / rr;
    if (th > h) { th = h; tw = h * rr; }
    ox = (w - tw) / 2; oy = (h - th) / 2;
    interno = { x: ox, y: oy, w: tw, h: th };
  }
  const p = daUnita(prim, ox, oy, tw, th, scambia);
  if (interno) p.push({ t: 'r', ...interno });
  return { prim: p, interno };
}

// ---------- Ribaltamenti e traslazione finale ----------

function ribalta(prim, w, h, o, v) {
  if (!o && !v) return prim;
  const X = x => o ? w - x : x, Y = y => v ? h - y : y;
  return prim.map(q => {
    if (q.t === 'l') return L(X(q.x1), Y(q.y1), X(q.x2), Y(q.y2));
    if (q.t === 'a') return { ...q, x1: X(q.x1), y1: Y(q.y1), x2: X(q.x2), y2: Y(q.y2), sweep: (o !== v) ? 1 - q.sweep : q.sweep };
    if (q.t === 'r') return { ...q, x: o ? w - q.x - q.w : q.x, y: v ? h - q.y - q.h : q.y };
    if (q.t === 'i') return { ...q, x: o ? w - q.x - q.w : q.x, y: v ? h - q.y - q.h : q.y, so: !!o, sv: !!v };
    return q;      // le etichette non si ribaltano
  });
}

function trasla(prim, dx, dy) {
  return prim.map(q => {
    if (q.t === 'l' || q.t === 'a') return { ...q, x1: q.x1 + dx, y1: q.y1 + dy, x2: q.x2 + dx, y2: q.y2 + dy };
    return { ...q, x: q.x + dx, y: q.y + dy };
  });
}

// ---------- Costruzione passo per passo ----------
// Divide le primitive di una guida nei passi con cui la si costruirebbe a mano. Restituisce gruppi di indici e i loro nomi.
export function passiDi(g, prim, conCornice) {
  const n = conCornice ? prim.length - 1 : prim.length, gruppi = [], nomi = [];
  const metti = (indici, nome) => { const v = indici.filter(i => i >= 0 && i < n); if (v.length) { gruppi.push(v); nomi.push(nome); } };
  const serie = (da, a) => Array.from({ length: Math.max(0, a - da) }, (_, i) => da + i);
  if (conCornice) { gruppi.push([prim.length - 1]); nomi.push('Il rettangolo di proporzione vera'); }
  switch (g.tipo) {
    case 'terzi': case 'phi': case 'quinti': case 'griglia': {
      const vert = prim.filter(q => q.t === 'l' && q.x1 === q.x2).length;
      metti(serie(0, vert), 'Le divisioni verticali'); metti(serie(vert, n), 'Le divisioni orizzontali'); break;
    }
    case 'triangoli': metti([0], 'La diagonale'); metti([1], 'La perpendicolare dal primo angolo'); metti([2], 'La perpendicolare dall\'angolo opposto'); break;
    case 'spirale': for (let i = 0; i < n; i += 2) metti([i, i + 1], `Quadrato ${i / 2 + 1} e il suo quarto di cerchio`); break;
    case 'aurei': for (let i = 0; i < n; i++) metti([i], `Quadrato ${i + 1}`); break;
    case 'armatura':
      metti([0, 1], 'Le due diagonali');
      metti([2, 3], 'Dal primo angolo ai punti medi dei lati opposti'); metti([4, 5], 'Dal secondo angolo'); metti([6, 7], 'Dal terzo angolo'); metti([8, 9], 'Dal quarto angolo');
      if (g.rombo) metti(serie(10, 14), 'Il rombo tra i punti medi');
      if (g.mediane) metti(serie(g.rombo ? 14 : 10, n), 'Le mediane');
      break;
    case 'simmetria':
      metti([0, 1], 'Le due diagonali'); metti([2, 3, 4, 5], 'Le reciproche, perpendicolari alle diagonali');
      metti([6, 7], 'Le verticali per gli occhi'); metti([8, 9], 'Le orizzontali per gli occhi');
      if (g.estesa) { metti([10, 11], 'I lati dei rettangoli reciproci'); metti([12, 13], 'Le parallele per gli incroci con le diagonali'); metti([14, 15], 'Le mediane'); }
      break;
    case 'radice':
      metti([0, 1], 'Le due diagonali'); metti([2, 3, 4, 5], 'Le reciproche'); metti(serie(6, n), 'Le divisioni che ne derivano'); break;
    case 'formati': for (let i = 0; i < n; i += 2) metti([i, i + 1], prim[i + 1] && prim[i + 1].testo ? `Formato ${prim[i + 1].testo}` : 'Formato'); break;
    default: for (let i = 0; i < n; i++) metti([i], `Linea ${i + 1}`);
  }
  // Ciò che non è finito in nessun gruppo si aggiunge in coda, così non si perde nulla.
  const presi = new Set(gruppi.flat()), resto = serie(0, prim.length).filter(i => !presi.has(i));
  if (resto.length) { gruppi.push(resto); nomi.push('Le linee restanti'); }
  return { gruppi, nomi };
}

export function genera(g, riquadro) {
  const { x, y, w, h } = riquadro;
  if (!(w > 0 && h > 0)) return { prim: [], degenere: false };
  let e;
  switch (g.tipo) {
    case 'terzi': e = { prim: frazioni(w, h, [1 / 3, 2 / 3], [1 / 3, 2 / 3]) }; break;
    case 'phi': e = { prim: frazioni(w, h, [1 / (PHI * PHI), 1 / PHI], [1 / (PHI * PHI), 1 / PHI]) }; break;
    case 'quinti': e = { prim: frazioni(w, h, [.2, .4, .6, .8], [.2, .4, .6, .8]) }; break;
    case 'griglia': {
      const c = Math.max(1, Math.min(48, g.colonne | 0)), r = Math.max(1, Math.min(48, g.righe | 0));
      e = { prim: frazioni(w, h, Array.from({ length: c - 1 }, (_, i) => (i + 1) / c), Array.from({ length: r - 1 }, (_, i) => (i + 1) / r)) };
      break;
    }
    case 'centro': {
      const p = [];
      if (g.assi !== 'orizzontale') p.push(L(w / 2, 0, w / 2, h));
      if (g.assi !== 'verticale') p.push(L(0, h / 2, w, h / 2));
      e = { prim: p }; break;
    }
    case 'diagonali': e = { prim: g.una ? [L(0, h, w, 0)] : [L(0, 0, w, h), L(0, h, w, 0)] }; break;
    case 'metodo-diagonale': e = gMetodoDiagonale(w, h); break;
    case 'triangoli': e = gTriangoli(w, h); break;
    case 'spirale': e = gUnitaria(w, h, g, uAurei(true), PHI); break;
    case 'aurei': e = gUnitaria(w, h, g, uAurei(false), PHI); break;
    case 'armatura': e = gArmatura(w, h, g); break;
    case 'simmetria': e = gSimmetria(w, h, g); break;
    case 'radice': e = gUnitaria(w, h, g, uRadice(g.radice), (RADICI[g.radice] || RADICI.radice2).r); break;
    case 'rabatment': e = gRabatment(w, h, g); break;
    case 'formati': e = gFormati(w, h, g); break;
    case 'fuga': e = gFuga(w, h, g); break;
    case 'orizzonte': e = gOrizzonte(w, h, g); break;
    case 'linee': e = gLinee(w, h, g); break;
    case 'immagine': {
      if (!g.immagine) { e = { prim: [] }; break; }
      let iw = w, ih = h, ix = 0, iy = 0;
      if (g.vera && g.rapporto > 0) { ih = w / g.rapporto; if (ih > h) { ih = h; iw = h * g.rapporto; } ix = (w - iw) / 2; iy = (h - ih) / 2; }
      e = { prim: [{ t: 'i', id: g.immagine, x: ix, y: iy, w: iw, h: ih, so: false, sv: false }] }; break;
    }
    default: e = { prim: [] };
  }
  const interattiva = !!(tipo(g.tipo) && tipo(g.tipo).interattiva);     // le guide interattive non si ribaltano
  let passi = null;
  if (!interattiva && e.prim.length) {
    const p = passiDi(g, e.prim, !!e.interno && e.prim[e.prim.length - 1].t === 'r');
    passi = { totale: p.gruppi.length, nomi: p.nomi, mostrati: p.gruppi.length };
    if (Number.isInteger(g.passi) && g.passi >= 0 && g.passi < p.gruppi.length) {
      const tieni = new Set(p.gruppi.slice(0, g.passi).flat());
      e.prim = e.prim.filter((_, i) => tieni.has(i)); passi.mostrati = g.passi;
    }
  }
  const prim = trasla(interattiva ? e.prim : ribalta(e.prim, w, h, g.ribaltaO, g.ribaltaV), x, y);
  const interno = e.interno ? { x: x + e.interno.x, y: y + e.interno.y, w: e.interno.w, h: e.interno.h } : null;
  return { prim, degenere: !!e.degenere, interno, passi };
}

// Tracciato SVG di segmenti, archi e rettangoli (le etichette si disegnano a parte).
export function tracciato(prim) {
  const n = v => Math.round(v * 100) / 100;
  let d = '';
  for (const q of prim) {
    if (q.t === 'l') d += `M${n(q.x1)} ${n(q.y1)}L${n(q.x2)} ${n(q.y2)}`;
    else if (q.t === 'a') d += `M${n(q.x1)} ${n(q.y1)}A${n(q.rx)} ${n(q.ry)} 0 0 ${q.sweep} ${n(q.x2)} ${n(q.y2)}`;
    else if (q.t === 'r') d += `M${n(q.x)} ${n(q.y)}h${n(q.w)}v${n(q.h)}h${n(-q.w)}Z`;
  }
  return d;
}
