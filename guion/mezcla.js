// Une la narración con la música: la música baja sola cuando hay voz.
import { cancion } from '../video/musica.js';
const NIVEL = { baja: 0.55, media: 1, alta: 1.6 };

/** voz: Float32Array mono a 44100 Hz, o null. */
export function narrado({ dur, musica, sonidos, propia, voz, volumen = 'media' }) {
  const m = cancion({ dur, musica, sonidos: [], propia }), s = cancion({ dur, musica: { animo: 'ninguna' }, sonidos }), N = m.L.length, v = NIVEL[volumen] || 1;
  let g = 1; if (voz) { let e = 0, n = 0, pico = 0.001; for (let i = 0; i < voz.length; i += 3) { const a = Math.abs(voz[i]); if (a > 0.02) { e += a * a; n++; } if (a > pico) pico = a; } g = Math.min(6, 0.17 / Math.sqrt(e / (n || 1) || 1), 1.6 / pico); }
  let nivel = 0, baja = voz ? 0.4 : 0.8;
  for (let i = 0; i < N; i++) {
    const x = voz ? (voz[i] || 0) * g : 0, a = Math.abs(x); nivel = Math.max(a, nivel * 0.99994);
    const meta = voz ? (nivel > 0.025 ? 0.13 : 0.4) : 0.8; baja += (meta - baja) * (meta < baja ? 0.0009 : 0.00004);
    const k = baja * v; m.L[i] = Math.tanh(x + m.L[i] * k + s.L[i] * (voz ? 0.3 : 0.5)) * 0.97; m.R[i] = Math.tanh(x + m.R[i] * k + s.R[i] * (voz ? 0.3 : 0.5)) * 0.97;
  }
  return m;
}
