// Dibuja el video cuadro por cuadro: fondos con cámara, elementos que entran al decir su palabra, textos y subtítulos.
import { TAMANOS, dibujoAImagen } from '../idea/animador.js';
import { fotoAImagen } from '../idea/fotos.js';
import { Clip } from '../lib/clips.js';

const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), suave = (x) => { x = lim(x); return x * x * (3 - 2 * x); }, frenar = (x) => 1 - (1 - lim(x)) ** 3, lerp = (a, b, p) => a + (b - a) * p;
const rebote = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2), azar = (i, s = 0) => { const x = Math.sin((i + 1) * 127.1 + (s + 1) * 311.7) * 43758.5453; return x - Math.floor(x); };
const lienzo = (w, h) => { const c = new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; return [c, g]; };
let fuente; const cargarFuente = () => (fuente ||= document.fonts.load('850 40px Archivo', 'ÁÉñ¿10').catch(() => {}));

function cubrir(g, b, W, H, zoom = 1, dx = 0, dy = 0) {
  const w = b.displayWidth || b.width, h = b.displayHeight || b.height, e = Math.max(W / w, H / h) * zoom, sx = (w * e - W) / 2, sy = (h * e - H) / 2, x = -sx + dx * sx, y = -sy + dy * sy;
  b.draw ? b.draw(g, x, y, w * e, h * e) : g.drawImage(b, x, y, w * e, h * e);
}
/** Foto de forma muy distinta al video: se ve completa sobre una copia borrosa de sí misma. */
function encajar(b, W, H) {
  const r = b.width / b.height / (W / H); if (r > 0.6 && r < 1.9) return b;
  const [c, g] = lienzo(W, H); g.filter = `blur(${Math.round(W / 40)}px) brightness(.55)`; cubrir(g, b, W, H, 1.15); g.filter = 'none'; const e = Math.min(W / b.width, H / b.height); g.drawImage(b, (W - b.width * e) / 2, (H - b.height * e) / 2, b.width * e, b.height * e); b.close?.(); return c.transferToImageBitmap();
}
/** La sombra y el marco se dejan listos una sola vez para que el video corra fluido. */
function conSombra(b, tarjeta, max) {
  const e = Math.min(1.5, max / Math.max(b.width, b.height)), w = b.width * e, h = b.height * e, m = max * 0.07, borde = tarjeta ? max * 0.016 : 0, [c, g] = lienzo(w + m * 2, h + m * 2);
  g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = max * 0.035; g.shadowOffsetY = max * 0.014;
  if (tarjeta) { g.fillStyle = '#fff'; g.fillRect(m - borde, m - borde, w + borde * 2, h + borde * 2); g.shadowColor = 'transparent'; } g.drawImage(b, m, m, w, h); b.close?.(); return { img: c.transferToImageBitmap(), w, h };
}
const transparente = (b) => { const [, g] = lienzo(24, 24); g.drawImage(b, 0, 0, 24, 24); const d = g.getImageData(0, 0, 24, 24).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 40) n++; return n > 24; };

export class Pintor {
  #cola = Promise.resolve(); #v = 0; #cache = new Map();
  /** Carga las imágenes que cambiaron y calcula los tiempos. */
  montar(P) { const v = ++this.#v; return this.#fila(() => this.#montar(P, v)); }
  #fila(f) { const r = this.#cola.then(f); this.#cola = r.catch(() => {}); return r; }
  async #montar(P, v) {
    await cargarFuente(); if (v !== this.#v) return false; const [W, H] = TAMANOS[P.formato]; if (this.W !== W || this.H !== H) { this.soltar(); this.W = W; this.H = H; [this.c, this.g] = lienzo(W, H); [this.c2, this.g2] = lienzo(W, H); }
    this.P = P; this.vert = H > W; const usados = new Set(P.escenas.flatMap((e) => [e.fondo, ...e.elementos.map((x) => x.medio)]));
    for (const id of usados) { const m = P.medios[id], clave = [m.modo, m.svg?.length, m.foto && [m.foto.n, m.foto.fondo, m.foto.circulo, m.foto.voltear], m.video?.n].join('|'), ya = this.#cache.get(id); if (ya?.clave === clave) continue; ya?.cerrar(); const r = await this.#cargar(m).catch(() => ({ falta: m.nombre })); this.#cache.set(id, { ...r, clave, cerrar() { r.clip?.cerrar(); r.img?.close?.(); } }); if (v !== this.#v) return false; }
    this.#tiempos(); return true;
  }
  async #cargar(m) {
    const { W, H } = this, grande = Math.max(W, H);
    if (m.video) try { return { clip: await Clip.abrir(m.video.blob), llena: true }; } catch (e) { if (!m.foto && !m.svg) throw e; }
    if (!m.foto && !m.svg) return { falta: m.nombre };
    const llena = m.esFondo || (m.modo === 'pantalla' && !!m.foto), b = m.foto ? await fotoAImagen({ ...m.foto, fondo: m.foto.fondo && m.modo === 'recorte' && !m.esFondo, circulo: m.foto.circulo && !llena }, llena ? grande : 1200) : await dibujoAImagen(m.svg, llena ? grande : 1000);
    if (llena) return { img: encajar(b, W, H), llena }; return conSombra(b, m.modo !== 'recorte' || !transparente(b), Math.min(W, H) * 0.95);
  }
  #tiempos() {
    const { P } = this, p = P.palabras, seg = (x) => Math.max(0, p[x.i].t0 + (x.ajuste || 0) - 0.04);
    this.E = P.escenas.map((e, n) => ({ ...e, n, t0: n ? p[e.desde].t0 - 0.08 : 0, t1: n + 1 < P.escenas.length ? p[P.escenas[n + 1].desde].t0 - 0.08 : P.dur }));
    for (const e of this.E) { e.el = e.elementos.map((x) => ({ ...x, t: lim(seg(x), e.t0, e.t1 - 0.2) })).sort((a, b) => a.t - b.t); e.tx = e.textos.map((x) => ({ ...x, t: seg(x) })); e.ev = e.eventos.map((x) => ({ ...x, t: seg(x) })); }
    this.S = []; let a = 0; const maxP = this.vert ? 4 : 7, maxL = this.vert ? 20 : 38; // subtítulos en grupos cortos
    for (let i = 0; i < p.length; i++) { const largo = p.slice(a, i + 1).map((x) => x.w).join(' ').length; if (i === p.length - 1 || p[i].pausa === 2 || i - a + 1 >= maxP || largo + p[i + 1].w.length > maxL || (p[i].pausa && i - a >= 2)) { const u = this.S.at(-1); if (i === a && u && p[u.b].f === p[a].f && u.b - u.a > 2 && p[i].pausa === 2) { a -= 2; u.b -= 2; u.t1 = p[u.b].t1; } this.S.push({ a, b: i, t0: p[a].t0 - 0.05, t1: p[i].t1 + 0.5 }); a = i + 1; } }
    this.S.forEach((s, i) => { if (this.S[i + 1]) s.t1 = Math.min(s.t1, this.S[i + 1].t0); });
  }
  /** Efectos de sonido en su segundo. */
  sonidos() { const l = []; for (const e of this.E) { if (e.n) l.push({ tipo: 'viento', t: Math.max(0, e.t0 - 0.3) }); e.el.forEach((x) => l.push({ tipo: 'pop', t: x.t })); e.ev.forEach((x) => l.push({ tipo: { impacto: 'golpe', temblor: 'golpe', destello: 'campana', zoom: 'viento', explosion: 'explosion' }[x.tipo], t: x.t })); } return l; }
  #m(id) { return this.#cache.get(id) || {}; }
  escenaEn(t) { let i = this.E.length - 1; while (i > 0 && t < this.E[i].t0) i--; return this.E[i]; }

  cuadro(t) { return this.#fila(() => this.#cuadro(t)); }
  async #cuadro(t) {
    const { g, g2, W, H } = this, e = this.escenaEn(t), ant = e.n && t - e.t0 < 0.4 ? this.E[e.n - 1] : null;
    await this.#clips(e, t); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); this.#escena(g, e, t);
    if (ant) {
      const q = suave((t - e.t0) / 0.4), tipo = e.n % 3; await this.#clips(ant, ant.t1 - 0.01); g2.setTransform(1, 0, 0, 1, 0, 0); g2.globalAlpha = 1; g2.fillStyle = '#000'; g2.fillRect(0, 0, W, H); this.#escena(g2, ant, ant.t1 - 0.01); g.save();
      if (tipo === 1) g.drawImage(this.c2, -W * q, 0); else { g.globalAlpha = 1 - q; if (tipo === 2) { g.translate(W / 2, H / 2); g.scale(1 + q * 0.7, 1 + q * 0.7); g.translate(-W / 2, -H / 2); } g.drawImage(this.c2, 0, 0); } g.restore();
    }
    if (this.P.subtitulos !== false) this.#subtitulos(g, t);
    const fin = lim((this.P.dur - t) / 0.4); if (fin < 1) { g.globalAlpha = 1 - fin; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    return this.c.transferToImageBitmap();
  }
  async #clips(e, t) {
    const f = this.#m(e.fondo), l = this.#llena(e, t), c = l ? this.#m(l.medio) : f; this.muestra = c.clip ? await c.clip.ir(Math.max(0, t - (l ? l.t : e.t0))).catch(() => null) : null;
  }
  #llena(e, t) { let r = null; for (const x of e.el) if (x.t <= t) { const m = this.#m(x.medio); r = m.llena ? x : r; } return r; }

  #escena(g, e, t) {
    const { W, H, vert } = this, l = this.#llena(e, t), ini = l ? l.t : e.t0, m = this.#m(l ? l.medio : e.fondo), fin = l ? e.el.find((x) => x.t > l.t && this.#m(x.medio).llena)?.t ?? e.t1 : e.t1, p = lim((t - ini) / Math.max(2.5, fin - ini + 0.4));
    let zoom = 1.06, dx = 0, sx = 0, sy = 0; const cam = l ? 'acercar' : e.camara; if (cam === 'acercar') zoom += 0.13 * p; else if (cam === 'alejar') zoom += 0.13 * (1 - p); else { zoom = 1.15; dx = (cam === 'derecha' ? 1 : -1) * lerp(-0.85, 0.85, p); }
    if (l) zoom += 0.12 * (1 - frenar((t - l.t) / 0.35));
    let brillo = 0, tono = '#fff'; for (const v of e.ev) { const d = t - v.t; if (d < 0 || d > 0.9) continue; if (v.tipo === 'zoom') zoom += 0.16 * Math.sin(Math.PI * Math.min(1, d / 0.9)); else if (v.tipo === 'destello') brillo = Math.max(brillo, 0.9 * (1 - d / 0.5)); else { const f = (1 - d / 0.9) ** 2 * Math.min(W, H) * (v.tipo === 'explosion' ? 0.03 : 0.018); sx += Math.sin(d * 83) * f; sy += Math.cos(d * 71) * f; zoom += 0.03; if (v.tipo === 'explosion' && d < 0.5) { brillo = Math.max(brillo, 0.85 * (1 - d / 0.5)); tono = '#ffb347'; } else if (v.tipo === 'impacto') brillo = Math.max(brillo, 0.45 * (1 - d / 0.2)); } }
    g.save(); g.translate(sx, sy);
    const b = m.clip ? this.muestra : m.img; if (b) cubrir(g, b, W, H, zoom, dx); else { const d = g.createLinearGradient(0, 0, 0, H); d.addColorStop(0, e.colores[0]); d.addColorStop(1, e.colores[1]); g.fillStyle = d; g.fillRect(-W * 0.1, -H * 0.1, W * 1.2, H * 1.2); }
    let s = g.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.4, W / 2, H * 0.5, Math.max(W, H) * 0.72); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = s; g.fillRect(-W * 0.1, -H * 0.1, W * 1.2, H * 1.2);
    this.#clima(g, e.clima, t - e.t0); this.#elementos(g, e, t, l); g.restore();
    if (brillo > 0) { g.globalAlpha = lim(brillo); g.fillStyle = tono; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    if (e.numero || e.titulo) this.#rotulo(g, e, t);
    for (const [i, x] of e.tx.entries()) { const hasta = Math.min(x.t + 3, e.tx[i + 1]?.t ?? e.t1); if (t >= x.t && t < hasta) { const q = rebote((t - x.t) / 0.35); g.save(); g.translate(W / 2, H * (vert ? 0.665 : 0.755)); g.scale(q, q); g.globalAlpha = lim((hasta - t) / 0.2); this.#letras(g, x.texto.toUpperCase(), 0, 0, Math.min(W, H) * (vert ? 0.1 : 0.105), '#ffd23f', W * 0.88); g.restore(); } }
  }
  #elementos(g, e, t, l) {
    const { W, H, vert } = this, S = Math.min(W, H), x0 = e.el.filter((x) => !this.#m(x.medio).llena && x.t <= t && !(l && x.t < l.t)), vis = x0.slice(-3); if (!vis.length) return;
    const ult = vis.at(-1).t, paso = suave((t - ult) / 0.35), n = vis.length, cA = vert ? 0.39 : 0.4;
    const sitio = (i, n) => (vert ? { x: W * (n > 1 ? 0.5 + (i % 2 ? 0.07 : -0.07) : 0.5), y: H * (cA + (n > 1 ? (i - (n - 1) / 2) * (n > 2 ? 0.175 : 0.24) : 0)), w: W * 0.8, h: H * [0.42, 0.23, 0.165][n - 1] } : { x: W * (0.5 + (n > 1 ? (i - (n - 1) / 2) * (n > 2 ? 0.31 : 0.42) : 0)), y: H * cA, w: W * [0.62, 0.39, 0.285][n - 1], h: H * [0.6, 0.54, 0.46][n - 1] });
    vis.forEach((x, i) => {
      const m = this.#m(x.medio), b = sitio(i, n), a = i < n - 1 ? sitio(i, n - 1) : b, X = lerp(a.x, b.x, paso), Y = lerp(a.y, b.y, paso), w = lerp(a.w, b.w, paso), h = lerp(a.h, b.h, paso), d = t - x.t, q = d < 0.34 ? 0.35 + 0.65 * rebote(d / 0.34) : 1 + 0.012 * (d - 0.34), giro = Math.sin(d * 1.3 + i) * 1.1 + (azar(x.i, 2) - 0.5) * 3 + (1 - frenar(d / 0.35)) * -8;
      g.save(); g.translate(X, Y + Math.sin(d * 1.9 + i) * S * 0.007); g.rotate((giro * Math.PI) / 180); g.scale(q, q); g.globalAlpha = lim(d / 0.09 + 0.25);
      if (m.img) { const k = Math.min(w / m.w, h / m.h); g.drawImage(m.img, (-m.img.width * k) / 2, (-m.img.height * k) / 2, m.img.width * k, m.img.height * k); }
      else { const u = Math.min(w, h * 1.8) * 0.8; g.fillStyle = 'rgba(12,16,34,.82)'; g.beginPath(); g.roundRect(-u / 2, -u * 0.22, u, u * 0.44, u * 0.04); g.fill(); this.#letras(g, m.falta || '', 0, 0, u * 0.13, '#fff', u * 0.86); }
      g.restore();
    });
  }
  #clima(g, c, t) {
    if (!c) return; const { W, H } = this, S = Math.min(W, H); g.save();
    if (c === 'humo') { for (let i = 0; i < 9; i++) { const r = S * (0.25 + 0.2 * azar(i)), x = ((azar(i, 1) * (W + 2 * r) + t * S * 0.05 * (0.5 + azar(i, 2))) % (W + 2 * r)) - r, y = H * (0.72 + 0.3 * azar(i, 3)), d = g.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, 'rgba(210,214,225,.2)'); d.addColorStop(1, 'rgba(210,214,225,0)'); g.fillStyle = d; g.fillRect(x - r, y - r, r * 2, r * 2); } }
    else for (let i = 0; i < (c === 'chispas' ? 50 : 130); i++) { const v = { lluvia: 1.7, nieve: 0.14, chispas: -0.2 }[c] * (0.6 + 0.8 * azar(i, 4)) * H, al = H * 1.1, y = ((((azar(i, 5) * al + v * t) % al) + al) % al) - H * 0.05, x = azar(i, 6) * W + (c === 'lluvia' ? 0 : Math.sin(t * 1.4 + i) * S * 0.03), r = S * 0.0035 * (0.5 + azar(i, 7)); g.globalAlpha = c === 'chispas' ? 0.4 + 0.6 * Math.abs(Math.sin(t * 5 + i)) : 0.6; g.fillStyle = { lluvia: '#cfe4ff', nieve: '#fff', chispas: '#ffab4a' }[c]; if (c === 'lluvia') g.fillRect(x, y, r * 0.6, r * 16); else { g.beginPath(); g.arc(x, y, r * 1.5, 0, 7); g.fill(); } }
    g.restore();
  }
  #rotulo(g, e, t) {
    const { W, H, vert } = this, S = Math.min(W, H), d = t - e.t0, dura = Math.min(4, e.t1 - e.t0); if (d > dura) return; const q = frenar(d / 0.4) * lim((dura - d) / 0.25), h = S * 0.125, x = W * 0.05, y = H * (vert ? 0.075 : 0.07); g.save(); g.beginPath(); g.rect(0, y - 4, W, h + 8); g.clip(); g.translate(-(1 - q) * W * 0.95, 0);
    g.textBaseline = 'middle'; g.textAlign = 'left'; let w = 0; if (e.numero) { g.font = `850 ${h * 0.86}px Archivo`; w = g.measureText(e.numero).width + h * 0.5; g.fillStyle = '#ffd23f'; g.fillRect(x, y, w, h); g.fillStyle = '#10131f'; g.fillText(e.numero, x + h * 0.25, y + h * 0.54); }
    if (e.titulo) { let z = h * 0.46; do { g.font = `750 ${z}px Archivo`; z *= 0.94; } while (g.measureText(e.titulo).width > W * 0.9 - w - h * 0.6 && z > 14); g.fillStyle = 'rgba(12,16,34,.9)'; g.fillRect(x + w, y, g.measureText(e.titulo).width + h * 0.6, h); g.fillStyle = '#fff'; g.fillText(e.titulo, x + w + h * 0.3, y + h * 0.54); } g.restore();
  }
  #letras(g, s, x, y, z, color, max) { g.font = `850 ${z}px Archivo`; const w = g.measureText(s).width; if (w > max) { z *= max / w; g.font = `850 ${z}px Archivo`; } g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.92)'; g.lineWidth = z * 0.2; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y); }
  #subtitulos(g, t) {
    const s = this.S.find((x) => t >= x.t0 && t < x.t1); if (!s) return; const { W, H, vert, P } = this, p = P.palabras; let z = Math.min(W, H) * (vert ? 0.068 : 0.056); const l = p.slice(s.a, s.b + 1).map((x) => x.w); g.font = `800 ${z}px Archivo`; const tot = g.measureText(l.join(' ')).width; if (tot > W * 0.9) z *= (W * 0.9) / tot;
    g.save(); g.font = `800 ${z}px Archivo`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = z * 0.22; g.strokeStyle = 'rgba(0,0,0,.9)'; const esp = g.measureText(' ').width, y = H * (vert ? 0.775 : 0.9); let x = (W - l.reduce((a, w) => a + g.measureText(w).width, 0) - esp * (l.length - 1)) / 2; let act = s.a; for (let i = s.a; i <= s.b; i++) if (p[i].t0 <= t + 0.03) act = i;
    const xs = l.map((w) => { const q = x; x += g.measureText(w).width + esp; return q; }); l.forEach((w, i) => g.strokeText(w, xs[i], y)); l.forEach((w, i) => { g.fillStyle = s.a + i === act ? '#ffd23f' : '#fff'; g.fillText(w, xs[i], y); }); g.restore();
  }
  soltar() { for (const c of this.#cache.values()) c.cerrar(); this.#cache.clear(); }
}
