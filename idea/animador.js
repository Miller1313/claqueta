// Ejecuta el código de una animación en un Worker aislado y devuelve sus cuadros.
const RAIZ = new URL('..', import.meta.url);
const FUENTES = [['Fredoka', 'fredoka', { weight: '300 700' }], ['Archivo', 'archivo', { weight: '100 900', stretch: '62% 125%' }], ['Newsreader', 'newsreader', { weight: '200 800' }], ['Sora', 'sora', { weight: '100 800' }]];
let recursos;
const cargarRecursos = () => (recursos ||= Promise.all([
  fetch(new URL('idea/kit.js', RAIZ)).then((r) => r.text()),
  Promise.all(FUENTES.map(async ([n, f, o]) => [n, await (await fetch(new URL(`fuentes/${f}.woff2`, RAIZ))).arrayBuffer(), o])),
]).catch((e) => { recursos = null; throw e; }));

export const TAMANOS = { vertical: [1080, 1920], horizontal: [1920, 1080], cuadrado: [1080, 1080] };

/** Une el código de varias escenas en una sola animación. */
export const unir = (escenas) => `return k.secuencia([\n${escenas.map((e) => `[${e.dur}, function (k) {\n${e.codigo}\n}]`).join(',\n')}\n]);`;

/** Convierte el dibujo SVG de una pieza en imagen. */
export async function dibujoAImagen(svg, max = 900) {
  const d = new DOMParser().parseFromString(svg, 'image/svg+xml'), s = d.documentElement;
  if (s.nodeName !== 'svg' || d.querySelector('parsererror')) throw new Error('El dibujo no es un SVG válido.');
  const vb = (s.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number), w = vb[2] > 0 ? vb[2] : parseFloat(s.getAttribute('width')) || 300, h = vb[3] > 0 ? vb[3] : parseFloat(s.getAttribute('height')) || 300, e = max / Math.max(w, h);
  if (vb.length !== 4) s.setAttribute('viewBox', `0 0 ${w} ${h}`);
  s.setAttribute('width', Math.round(w * e)); s.setAttribute('height', Math.round(h * e)); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(s)); await i.decode();
  const c = document.createElement('canvas'); c.width = Math.round(w * e); c.height = Math.round(h * e); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
  return createImageBitmap(c);
}

export class Animador {
  #w; #espera; #cola = Promise.resolve();
  #pedir(msg, transferir, ms) {
    const r = this.#cola.then(() => new Promise((ok, mal) => {
      const w = this.#w; if (!w) return mal(new Error('La animación no está montada.'));
      const tope = setTimeout(() => { mal(new Error('El código tarda demasiado: puede tener un ciclo que nunca termina.')); this.cerrar(); }, ms);
      this.#espera = { ok: (v) => { clearTimeout(tope); ok(v); }, mal: (e) => { clearTimeout(tope); mal(e); } };
      w.postMessage(msg, transferir || []);
    }));
    this.#cola = r.catch(() => {}); return r;
  }
  /** piezas: { id: [ImageBitmap, ...] } */
  async montar({ codigo, piezas, W, H, dur, estilo }) {
    const [kit, fuentes] = await cargarRecursos(); this.cerrar();
    const antes = `${kit}\nself.__escena = function (k) { "use strict";\n`;
    const url = URL.createObjectURL(new Blob([antes.replace('self.__desde', String(antes.split('\n').length - 1)), codigo, '\n};'], { type: 'text/javascript' }));
    const w = (this.#w = new Worker(url)); this.#cola = Promise.resolve();
    w.onmessage = ({ data }) => { const e = this.#espera; this.#espera = null; if (this.#w !== w) return data.b?.close(); data.tipo === 'error' ? e?.mal(new Error(data.mensaje)) : e?.ok(data); };
    w.onerror = (ev) => { ev.preventDefault(); this.#espera?.mal(new Error(ev.message || 'El código tiene un error de escritura.')); this.#espera = null; };
    try { this.sonidos = (await this.#pedir({ tipo: 'montar', W, H, dur, estilo, piezas, fuentes }, null, 15000)).sonidos; } finally { URL.revokeObjectURL(url); }
    return this;
  }
  async cuadro(t) { return (await this.#pedir({ tipo: 'ir', t }, null, 8000)).b; }
  cerrar() { const w = this.#w, e = this.#espera; this.#w = this.#espera = null; w?.terminate(); e?.mal(new Error('Animación reemplazada.')); }
}
