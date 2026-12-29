// Visore WebGL2 di Velum.
// L'immagine è mostrata con un'anteprima (lato lungo fino a 2048 px) e, quando lo zoom
// lo richiede, con tasselli a piena risoluzione tagliati dall'immagine decodificata.
// Ogni punto passa per una matrice 3x3 (omografia): alla tappa 0 è l'identità, ma il
// motore è già pronto per ritaglio, rotazione e correzione prospettica.

export const LATO_ANTEPRIMA = 2048;
const LATO_TASSELLO = 1024;
const MAX_TASSELLI = 40;          // 40 tasselli da 1024 px: circa 160 MB di texture
const MAX_RICHIESTE = 4;

const VS = `#version 300 es
in vec2 a_pos;
uniform mat3 u_m;
uniform vec4 u_rect;   // x, y, larghezza, altezza in pixel immagine
out vec2 v_uv;
void main() {
  v_uv = a_pos;
  vec3 p = u_m * vec3(u_rect.xy + a_pos * u_rect.zw, 1.0);
  gl_Position = vec4(p.xy, 0.0, p.z);
}`;
const FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform vec3 u_asp;    // luminosità, contrasto, saturazione: le stesse formule dei filtri CSS
out vec4 o;
void main() {
  vec3 c = texture(u_tex, v_uv).rgb;
  c = clamp(c * u_asp.x, 0.0, 1.0);
  c = clamp((c - 0.5) * u_asp.y + 0.5, 0.0, 1.0);
  float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
  o = vec4(clamp(vec3(y) + (c - vec3(y)) * u_asp.z, 0.0, 1.0), 1.0);
}`;

// Algebra minima su matrici 3x3 in ordine per righe.
export const identita = () => [1, 0, 0, 0, 1, 0, 0, 0, 1];
export function per(a, b) {
  const r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
    r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return r;
}
export function inversa(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return identita();
  return [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map(v => v / det);
}
export function applica(m, x, y) {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
}

export class Visore {
  constructor(tela, alCambio) {
    this.tela = tela;
    this.alCambio = alCambio || (() => {});
    const gl = tela.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 non disponibile');
    this.gl = gl;
    this.maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this._prog = this._programma();
    this.img = null;                 // { w, h, intera, anteprima: {tex, w, h} }
    this.tasselli = new Map();       // chiave "tx,ty" -> { tex, uso } oppure { attesa: true }
    this.inCorso = 0;
    this.orologio = 0;
    this.scala = 1; this.tx = 0; this.ty = 0;   // immagine -> pixel CSS dello schermo
    this.adattata = true;
    this.omografia = identita();
    this.doc = { w: 1, h: 1 };       // dimensioni del documento mostrato (ritaglio o ingombro)
    this.forbice = false;            // taglia il disegno al rettangolo del documento
    this.margine = 16;               // spazio attorno al documento quando è adattato alla finestra
    this.sfondo = [0.114, 0.114, 0.114];
    this._richiesto = false;
    this._generazione = 0;
    new ResizeObserver(() => { if (this.adattata) this.adatta(); else this.ridisegna(); }).observe(tela);
    tela.addEventListener('webglcontextlost', e => e.preventDefault());
    tela.addEventListener('webglcontextrestored', () => { this._prog = this._programma(); this._perso(); });
  }

  _programma() {
    const gl = this.gl;
    const compila = (tipo, src) => {
      const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, compila(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, compila(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, 'a_pos');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    return { p, vao, m: gl.getUniformLocation(p, 'u_m'), rect: gl.getUniformLocation(p, 'u_rect'), tex: gl.getUniformLocation(p, 'u_tex'), asp: gl.getUniformLocation(p, 'u_asp') };
  }

  _texture(sorgente) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, sorgente);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  _svuotaTasselli() {
    for (const t of this.tasselli.values()) if (t.tex) this.gl.deleteTexture(t.tex);
    this.tasselli.clear();
  }

  _perso() {
    // Dopo la perdita del contesto le texture non esistono più: si ricrea l'anteprima.
    this.tasselli.clear();
    if (this.img && this.img.sorgenteAnteprima) {
      this.img.anteprima.tex = this._texture(this.img.sorgenteAnteprima);
      this.ridisegna();
    }
  }

  // intera: ImageBitmap a piena risoluzione (può essere null se la decodifica piena fallisce)
  // anteprima: ImageBitmap ridotta; w, h: dimensioni reali dell'immagine
  imposta({ intera, anteprima, w, h }) {
    this.svuota();
    this._generazione++;
    this.img = {
      w, h, intera,
      sorgenteAnteprima: anteprima,
      anteprima: { tex: this._texture(anteprima), w: anteprima.width, h: anteprima.height },
    };
    this.omografia = identita();
    this.doc = { w, h };
    this.forbice = false;
    this.adatta();
  }

  // Imposta la trasformazione immagine -> documento e le dimensioni del documento.
  geometria(H, w, h, forbice, adatta = true) {
    if (!this.img) return;
    this.omografia = H; this.doc = { w, h }; this.forbice = !!forbice;
    if (adatta || this.adattata) this.adatta(); else { this._limita(); this.ridisegna(); }
  }
  aSchermo(x, y) { return [this.tx + this.scala * x, this.ty + this.scala * y]; }
  daSchermo(x, y) { return [(x - this.tx) / this.scala, (y - this.ty) / this.scala]; }

  svuota() {
    this._svuotaTasselli();
    if (this.img) {
      this.gl.deleteTexture(this.img.anteprima.tex);
      if (this.img.intera) this.img.intera.close();
      if (this.img.sorgenteAnteprima && this.img.sorgenteAnteprima !== this.img.intera) this.img.sorgenteAnteprima.close();
    }
    this.img = null;
    this.ridisegna();
  }

  // Rettangolo dell'immagine (dalla tappa 2a: del ritaglio) in pixel CSS della tela.
  riquadro() {
    if (!this.img) return null;
    return { x: this.tx, y: this.ty, w: this.doc.w * this.scala, h: this.doc.h * this.scala };
  }

  get dimCss() { return [this.tela.clientWidth, this.tela.clientHeight]; }

  adatta() {
    if (!this.img) { this.ridisegna(); return; }
    const [W, H] = this.dimCss, m = Math.min(this.margine, W / 4, H / 4);
    // Le immagini piccole non si ingrandiscono oltre il 100%.
    const s = Math.min((W - 2 * m) / this.doc.w, (H - 2 * m) / this.doc.h, 1 / (window.devicePixelRatio || 1));
    this.scala = Math.max(s, 1e-4);
    this.tx = (W - this.doc.w * this.scala) / 2;
    this.ty = (H - this.doc.h * this.scala) / 2;
    this.adattata = true;
    this.ridisegna();
  }

  // Lo zoom 1 corrisponde a un pixel immagine per pixel fisico dello schermo.
  get zoom() { return this.scala * (window.devicePixelRatio || 1); }

  zoomA(z, cx, cy) {
    if (!this.img) return;
    const [W, H] = this.dimCss;
    if (cx === undefined) { cx = W / 2; cy = H / 2; }
    const dpr = window.devicePixelRatio || 1;
    const nuova = Math.min(Math.max(z, 0.02), 16) / dpr;
    const ix = (cx - this.tx) / this.scala, iy = (cy - this.ty) / this.scala;
    this.scala = nuova;
    this.tx = cx - ix * nuova; this.ty = cy - iy * nuova;
    this.adattata = false;
    this._limita();
    this.ridisegna();
  }

  sposta(dx, dy) {
    if (!this.img) return;
    this.tx += dx; this.ty += dy; this.adattata = false;
    this._limita();
    this.ridisegna();
  }

  _limita() {
    // L'immagine non può uscire del tutto dalla finestra.
    const [W, H] = this.dimCss, bordo = 64;
    const w = this.doc.w * this.scala, h = this.doc.h * this.scala;
    this.tx = Math.min(Math.max(this.tx, bordo - w), W - bordo);
    this.ty = Math.min(Math.max(this.ty, bordo - h), H - bordo);
  }

  ridisegna() {
    if (this._richiesto) return;
    this._richiesto = true;
    requestAnimationFrame(() => { this._richiesto = false; this._disegna(); });
  }

  // Matrice completa: pixel immagine -> coordinate di ritaglio WebGL.
  _matrice(W, H) {
    const vista = [this.scala, 0, this.tx, 0, this.scala, this.ty, 0, 0, 1];
    const clip = [2 / W, 0, -1, 0, -2 / H, 1, 0, 0, 1];
    return per(clip, per(vista, this.omografia));
  }

  _disegna() {
    const gl = this.gl, tela = this.tela;
    const dpr = window.devicePixelRatio || 1;
    const [W, H] = this.dimCss;
    const pw = Math.max(1, Math.round(W * dpr)), ph = Math.max(1, Math.round(H * dpr));
    if (tela.width !== pw || tela.height !== ph) { tela.width = pw; tela.height = ph; }
    gl.viewport(0, 0, pw, ph);
    gl.clearColor(this.sfondo[0], this.sfondo[1], this.sfondo[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const img = this.img;
    if (img && W > 0 && H > 0) {
      const m = this._matrice(W, H);
      if (this.forbice) {
        const x0 = Math.max(0, Math.round(this.tx * dpr)), y0 = Math.max(0, Math.round(this.ty * dpr));
        const x1 = Math.min(pw, Math.round((this.tx + this.doc.w * this.scala) * dpr)), y1 = Math.min(ph, Math.round((this.ty + this.doc.h * this.scala) * dpr));
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(x0, ph - y1, Math.max(0, x1 - x0), Math.max(0, y1 - y0));
      }
      gl.useProgram(this._prog.p);
      gl.bindVertexArray(this._prog.vao);
      // WebGL vuole le matrici per colonne: si passa la trasposta.
      gl.uniformMatrix3fv(this._prog.m, false, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);
      gl.uniform1i(this._prog.tex, 0);
      const asp = this.aspetto || { b: 1, c: 1, s: 1 };
      gl.uniform3f(this._prog.asp, asp.b, asp.c, asp.s);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, img.anteprima.tex);
      gl.uniform4f(this._prog.rect, 0, 0, img.w, img.h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Tasselli a piena risoluzione, solo se l'anteprima non basta più.
      const pixelPerPixel = this.zoom;
      const anteprimaBasta = pixelPerPixel <= (img.anteprima.w / img.w) * 1.02;
      if (img.intera && !anteprimaBasta && img.anteprima.w < img.w) {
        const inv = inversa(per([this.scala, 0, this.tx, 0, this.scala, this.ty, 0, 0, 1], this.omografia));
        const angoli = [applica(inv, 0, 0), applica(inv, W, 0), applica(inv, 0, H), applica(inv, W, H)];
        const x0 = Math.max(0, Math.min(...angoli.map(a => a[0]))), x1 = Math.min(img.w, Math.max(...angoli.map(a => a[0])));
        const y0 = Math.max(0, Math.min(...angoli.map(a => a[1]))), y1 = Math.min(img.h, Math.max(...angoli.map(a => a[1])));
        if (x1 > x0 && y1 > y0) {
          this.orologio++;
          for (let ty = Math.floor(y0 / LATO_TASSELLO); ty * LATO_TASSELLO < y1; ty++) {
            for (let tx = Math.floor(x0 / LATO_TASSELLO); tx * LATO_TASSELLO < x1; tx++) {
              const t = this._tassello(tx, ty);
              if (t && t.tex) {
                t.uso = this.orologio;
                gl.bindTexture(gl.TEXTURE_2D, t.tex);
                gl.uniform4f(this._prog.rect, tx * LATO_TASSELLO, ty * LATO_TASSELLO, t.w, t.h);
                gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
              }
            }
          }
        }
      }
      gl.disable(gl.SCISSOR_TEST);
    }
    this.alCambio();
  }

  _tassello(tx, ty) {
    const chiave = tx + ',' + ty;
    let t = this.tasselli.get(chiave);
    if (t) return t;
    if (this.inCorso >= MAX_RICHIESTE) return null;
    const img = this.img, gen = this._generazione;
    const x = tx * LATO_TASSELLO, y = ty * LATO_TASSELLO;
    const w = Math.min(LATO_TASSELLO, img.w - x), h = Math.min(LATO_TASSELLO, img.h - y);
    t = { attesa: true, w, h, uso: this.orologio };
    this.tasselli.set(chiave, t);
    this.inCorso++;
    createImageBitmap(img.intera, x, y, w, h).then(bmp => {
      this.inCorso--;
      if (gen !== this._generazione) { bmp.close(); return; }
      t.tex = this._texture(bmp); t.attesa = false;
      bmp.close();
      this._sfoltisci();
      this.ridisegna();
    }).catch(() => { this.inCorso--; this.tasselli.delete(chiave); });
    return t;
  }

  _sfoltisci() {
    if (this.tasselli.size <= MAX_TASSELLI) return;
    const pronti = [...this.tasselli.entries()].filter(([, t]) => t.tex).sort((a, b) => a[1].uso - b[1].uso);
    while (this.tasselli.size > MAX_TASSELLI && pronti.length) {
      const [k, t] = pronti.shift();
      if (t.uso === this.orologio) break;       // non si tolgono i tasselli visibili
      this.gl.deleteTexture(t.tex);
      this.tasselli.delete(k);
    }
  }

  // Stima della memoria occupata dalle texture, in megabyte.
  diagnostica() {
    if (!this.img) return null;
    let px = this.img.anteprima.w * this.img.anteprima.h, n = 0;
    for (const t of this.tasselli.values()) if (t.tex) { px += t.w * t.h; n++; }
    return {
      dimensioni: `${this.img.w} × ${this.img.h}`,
      megapixel: (this.img.w * this.img.h / 1e6).toFixed(1),
      tasselli: n,
      textureMB: (px * 4 / 1048576).toFixed(0),
      interaMB: this.img.intera ? (this.img.w * this.img.h * 4 / 1048576).toFixed(0) : '0',
      maxTexture: this.maxTexture,
    };
  }
}
