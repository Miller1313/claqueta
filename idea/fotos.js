// Prepara las fotos que sube la persona: quitar fondo liso, recortar en círculo y voltear.
import { crear } from '../util.js';

/** Vuelve transparente el color liso que toca los bordes de la foto. */
function sinFondo(c) {
  const g = c.getContext('2d'), { width: W, height: H } = c, im = g.getImageData(0, 0, W, H), d = im.data, orilla = [];
  for (let x = 0; x < W; x += 2) orilla.push(x, x + (H - 1) * W); for (let y = 0; y < H; y += 2) orilla.push(y * W, y * W + W - 1);
  if (orilla.filter((i) => d[i * 4 + 3] < 20).length > orilla.length * 0.3) return; // ya es transparente
  const cuenta = {}; for (const i of orilla) { const k = [0, 1, 2].map((n) => d[i * 4 + n] >> 4).join(); (cuenta[k] ||= [0, 0, 0, 0])[3]++; for (let n = 0; n < 3; n++) cuenta[k][n] += d[i * 4 + n]; }
  const m = Object.values(cuenta).sort((a, b) => b[3] - a[3])[0], f = [m[0] / m[3], m[1] / m[3], m[2] / m[3]];
  const dist = (i) => Math.hypot(d[i * 4] - f[0], d[i * 4 + 1] - f[1], d[i * 4 + 2] - f[2]), visto = new Uint8Array(W * H), pila = orilla.filter((i) => dist(i) < 46);
  for (const i of pila) visto[i] = 1;
  while (pila.length) { const i = pila.pop(), x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !visto[j] && dist(j) < 46) { visto[j] = 1; pila.push(j); } }
  for (let i = 0; i < W * H; i++) if (visto[i]) d[i * 4 + 3] = 0; else { const x = i % W; if ((x && visto[i - 1]) || (x < W - 1 && visto[i + 1]) || visto[i - W] || visto[i + W]) d[i * 4 + 3] *= 0.5; }
  g.putImageData(im, 0, 0);
}
/** Quita los bordes vacíos para que la pieza conserve su tamaño en la animación. */
function recortar(c) {
  const { width: W, height: H } = c, d = c.getContext('2d').getImageData(0, 0, W, H).data; let a = W, b = H, x2 = -1, y2 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 12) { if (x < a) a = x; if (x > x2) x2 = x; if (y < b) b = y; if (y > y2) y2 = y; }
  if (x2 < 0) return c; const r = crear('canvas', { width: x2 - a + 1, height: y2 - b + 1 }); r.getContext('2d').drawImage(c, -a, -b); return r;
}
export async function fotoAImagen(f, max = 1000) {
  const b = await createImageBitmap(f.blob, { imageOrientation: 'from-image' }).catch(() => { throw new Error('No se pudo leer esa imagen. Usa PNG, JPG o WebP.'); });
  const k = Math.min(1, max / Math.max(b.width, b.height)), lado = Math.min(b.width, b.height);
  let c = f.circulo ? crear('canvas', { width: Math.round(lado * k), height: Math.round(lado * k) }) : crear('canvas', { width: Math.max(1, Math.round(b.width * k)), height: Math.max(1, Math.round(b.height * k)) });
  const x = c.getContext('2d', { willReadFrequently: true });
  if (f.voltear) { x.translate(c.width, 0); x.scale(-1, 1); }
  if (f.circulo) { x.beginPath(); x.arc(c.width / 2, c.width / 2, c.width / 2, 0, 7); x.clip(); x.drawImage(b, (b.width - lado) / 2, (b.height - lado) / 3, lado, lado, 0, 0, c.width, c.width); } else x.drawImage(b, 0, 0, c.width, c.height);
  b.close(); if (f.fondo && !f.circulo) { sinFondo(c); c = recortar(c); } return createImageBitmap(c);
}
