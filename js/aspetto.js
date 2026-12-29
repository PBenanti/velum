// Aspetto dell'immagine: regolazioni di base (salvate nella ricetta, non distruttive) e viste di analisi
// (un modo di guardare la foto durante la lezione, non salvato). Modulo puro, verificato da tests/aspetto.test.mjs.
// Le regolazioni usano le stesse formule dei filtri CSS, così visore (WebGL), confronto, proiezione ed esportazione coincidono.

export const regolaNeutra = () => ({ l: 0, c: 0, s: 0, bn: false });
const lim = (v, a, b) => Math.max(a, Math.min(b, Number.isFinite(+v) ? +v : 0));
export function regolaValida(r) {
  if (!r || typeof r !== 'object') return regolaNeutra();
  return { l: Math.round(lim(r.l, -100, 100)), c: Math.round(lim(r.c, -100, 100)), s: Math.round(lim(r.s, -100, 100)), bn: !!r.bn };
}
export const eNeutra = r => !r || (!r.l && !r.c && !r.s && !r.bn);

// Luminosità: da metà a doppio. Contrasto: da 0,4 a 1,6. Saturazione: da 0 a 2; «bianco e nero» la porta a 0.
export function coefficienti(r) {
  const v = regolaValida(r);
  const tre = x => Math.round(x * 1000) / 1000;
  return { b: tre(2 ** (v.l / 100)), c: tre(1 + 0.6 * v.c / 100), s: v.bn ? 0 : tre(1 + v.s / 100) };
}
export function filtroRegola(r) {
  if (eNeutra(r)) return '';
  const k = coefficienti(r), p = [];
  if (k.b !== 1) p.push(`brightness(${k.b})`);
  if (k.c !== 1) p.push(`contrast(${k.c})`);
  if (k.s !== 1) p.push(`saturate(${k.s})`);
  return p.join(' ');
}
// La stessa trasformazione su un colore (componenti da 0 a 1): serve ai test e documenta ciò che fa lo shader.
export function applicaRegola(rgb, r) {
  const k = coefficienti(r), t = x => Math.max(0, Math.min(1, x));
  let c = rgb.map(x => t(x * k.b)).map(x => t((x - 0.5) * k.c + 0.5));
  const y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return c.map(x => t(y + (x - y) * k.s));
}

export const VISTE = [
  { id: 'normale', nome: 'Normale' },
  { id: 'bn', nome: 'Bianco e nero', nota: 'Senza il colore restano luce e forma.' },
  { id: 'toni3', nome: 'Tre toni', nota: 'Luci, mezzi toni e ombre: la distribuzione dei pesi.' },
  { id: 'toni2', nome: 'Due toni', nota: 'Solo chiaro e scuro: il disegno essenziale.' },
  { id: 'masse', nome: 'Masse (sfocata)', nota: 'Come a occhi socchiusi: spariscono i dettagli, restano le masse.' },
  { id: 'notan', nome: 'Masse a tre toni', nota: 'Sfocata e ridotta a tre toni: lo schema della composizione.' },
  { id: 'contorni', nome: 'Contorni', nota: 'Solo i bordi: linee e direzioni.' },
];
export const vistaValida = id => (VISTE.some(v => v.id === id) ? id : 'normale');
// «larghezza» è quella dell'immagine sullo schermo, in pixel: la sfocatura ne segue la scala.
export function filtroVista(id, larghezza = 1000) {
  const r = Math.max(2, Math.round(larghezza * 0.012 * 10) / 10);
  switch (id) {
    case 'bn': return 'grayscale(1)';
    case 'toni3': return 'grayscale(1) url(#velum-toni3)';
    case 'toni2': return 'grayscale(1) url(#velum-toni2)';
    case 'masse': return `blur(${r}px)`;
    case 'notan': return `grayscale(1) blur(${r}px) url(#velum-toni3)`;
    case 'contorni': return 'grayscale(1) blur(0.6px) url(#velum-contorni)';
    default: return '';
  }
}
export const vistaSfocata = id => id === 'masse' || id === 'notan';
// Filtri SVG a cui le viste fanno riferimento: vanno messi una volta nel documento.
export const FILTRI_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
<filter id="velum-toni3" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%"><feComponentTransfer><feFuncR type="discrete" tableValues="0.06 0.5 0.96"/><feFuncG type="discrete" tableValues="0.06 0.5 0.96"/><feFuncB type="discrete" tableValues="0.06 0.5 0.96"/></feComponentTransfer></filter>
<filter id="velum-toni2" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%"><feComponentTransfer><feFuncR type="discrete" tableValues="0.06 0.96"/><feFuncG type="discrete" tableValues="0.06 0.96"/><feFuncB type="discrete" tableValues="0.06 0.96"/></feComponentTransfer></filter>
<filter id="velum-contorni" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%"><feConvolveMatrix order="3" kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1" preserveAlpha="true"/><feComponentTransfer><feFuncR type="linear" slope="4"/><feFuncG type="linear" slope="4"/><feFuncB type="linear" slope="4"/></feComponentTransfer></filter>
</defs></svg>`;
