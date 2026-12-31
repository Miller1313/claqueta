// Música y efectos originales, sintetizados aquí mismo: sin derechos de autor.
const SR = 44100;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const TAU = Math.PI * 2;

// Cada pista: tempo, acordes (4 compases) y patrón.
const PISTAS = {
  calma: { bpm: 88, acordes: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 66]] },
  pulso: { bpm: 116, acordes: [[52, 59, 64, 67], [48, 55, 60, 64], [55, 59, 62, 67], [50, 57, 62, 66]] },
  fiesta: { bpm: 100, acordes: [[57, 60, 64, 69], [53, 57, 60, 65], [48, 55, 60, 64], [55, 59, 62, 67]] },
};

export function generar({ dur, tipo = 'pulso', toques = [], cortes = [] }) {
  const N = Math.ceil(dur * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  let semilla = 7;
  const ruido = () => ((semilla = (semilla * 16807) % 2147483647) / 1073741823.5) - 1;

  const poner = (t0, d, vol, pan, onda) => {
    const a = Math.max(0, Math.round(t0 * SR)), b = Math.min(N, Math.round((t0 + d) * SR));
    const gl = vol * Math.sqrt((1 - pan) / 2), gr = vol * Math.sqrt((1 + pan) / 2);
    for (let i = a; i < b; i++) { const v = onda((i - a) / SR); L[i] += v * gl; R[i] += v * gr; }
  };
  const bombo = (t, v = 0.8) => poner(t, 0.35, v, 0, (x) => Math.sin(TAU * (48 * x + 5.5 * (1 - Math.exp(-x * 28)))) * Math.exp(-x * 9));
  const palma = (t, v = 0.3) => poner(t, 0.2, v, 0.1, (x) => ruido() * Math.exp(-x * 24) * (0.6 + 0.4 * Math.sin(TAU * 1100 * x)));
  const plato = (t, v = 0.08, p = 0.3) => { let u = 0; poner(t, 0.06, v, p, (x) => { const n = ruido(), y = n - u; u = n; return y * Math.exp(-x * 70); }); };
  const bajo = (t, m, d, v = 0.34) => poner(t, d, v, 0, (x) => { const w = TAU * hz(m) * x; return (Math.sin(w) + 0.35 * Math.sin(2 * w) + 0.12 * Math.sin(3 * w)) * Math.min(1, x * 90) * Math.min(1, (d - x) * 25); });
  const tecla = (t, m, v = 0.13, p = 0) => poner(t, 1.4, v, p, (x) => { const w = TAU * hz(m) * x; return Math.sin(w + 1.3 * Math.exp(-x * 7) * Math.sin(2 * w)) * Math.exp(-x * 3.4) * Math.min(1, x * 300); });
  const marimba = (t, m, v = 0.2, p = 0) => poner(t, 0.6, v, p, (x) => { const w = TAU * hz(m) * x; return (Math.sin(w) * Math.exp(-x * 9) + 0.35 * Math.sin(3.98 * w) * Math.exp(-x * 30)) * Math.min(1, x * 500); });
  const pulso = (t, m, d, v = 0.07, p = 0) => poner(t, d, v, p, (x) => { const w = TAU * hz(m) * x; let s = 0; for (let k = 1; k < 7; k++) s += (Math.sin(k * w) / k) * Math.exp(-x * k * 5); return s * Math.min(1, x * 200) * Math.min(1, (d - x) * 40); });
  const colchon = (t, m, d, v = 0.045, p = 0) => poner(t, d, v, p, (x) => { const w = TAU * hz(m) * x; return (Math.sin(w) + Math.sin(w * 1.004) + 0.4 * Math.sin(w * 2.003)) * Math.min(1, x * 1.6) * Math.min(1, (d - x) * 1.6); });

  if (PISTAS[tipo]) {
    const { bpm, acordes } = PISTAS[tipo];
    const q = 60 / bpm, compas = q * 4;
    const arranque = cortes[0] ?? 0; // el ritmo entra con la marca, después del gancho
    for (let c = 0, t = 0; t < dur; c++, t += compas) {
      const ac = acordes[c % 4], fuerte = t + 0.05 >= arranque - compas / 2;
      ac.forEach((m, i) => colchon(t, m, compas + 0.4, tipo === 'pulso' ? 0.03 : 0.045, i % 2 ? 0.5 : -0.5));
      if (tipo === 'calma') {
        [0, 1, 2, 3, 2, 1, 3, 2].forEach((k, i) => tecla(t + i * q / 2, ac[k] + 12, 0.12, i % 2 ? 0.35 : -0.35));
        if (fuerte) { bombo(t, 0.5); bombo(t + 2.5 * q, 0.38); palma(t + q, 0.12); palma(t + 3 * q, 0.12); bajo(t, ac[0] - 12, 1.8 * q, 0.26); bajo(t + 2.5 * q, ac[0] - 12, 1.2 * q, 0.22); }
      } else if (tipo === 'pulso') {
        for (let i = 0; i < 16; i++) pulso(t + i * q / 4, ac[[0, 2, 1, 3, 2, 1, 3, 2][i % 8]] + 12, q / 4, i % 4 ? 0.07 : 0.1, i % 2 ? 0.45 : -0.45);
        if (fuerte) for (let i = 0; i < 4; i++) { bombo(t + i * q, 0.75); plato(t + (i + 0.5) * q, 0.14); if (i % 2) palma(t + i * q, 0.24); bajo(t + (i + 0.5) * q, ac[0] - 12, q * 0.42); bajo(t + i * q + 0.75 * q, ac[0] - 12, q * 0.22, 0.24); }
      } else {
        [0, 1.5, 3, 4, 5.5, 7].forEach((x, i) => marimba(t + x * q / 2, ac[[3, 2, 3, 1, 2, 3][i]] + 12, 0.2, i % 2 ? 0.3 : -0.3));
        if (fuerte) {
          for (let i = 0; i < 4; i++) bombo(t + i * q, 0.7);
          [0.75, 1.5, 2.75, 3.5].forEach((x) => palma(t + x * q, 0.24));
          for (let i = 0; i < 8; i++) plato(t + i * q / 2, 0.08, -0.3);
          [0, 1.5, 2, 3.5].forEach((x) => bajo(t + x * q, ac[0] - 12, q * 0.45));
        }
      }
    }
    // Bajar la música bajo cada toque para que el clic se escuche.
    for (const t of toques) for (let i = Math.max(0, ((t - 0.03) * SR) | 0); i < Math.min(N, (t + 0.18) * SR); i++) { L[i] *= 0.6; R[i] *= 0.6; }
  }

  for (const t of cortes) { // barrido en cada cambio de escena
    let y = 0;
    poner(t - 0.22, 0.5, 0.3, 0, (x) => { const e = Math.sin(Math.PI * x / 0.5) ** 2; y += (0.04 + 0.22 * e) * (ruido() - y); return y * e; });
  }
  for (const t of toques) { // toque en pantalla
    poner(t, 0.07, 0.34, 0, (x) => Math.sin(TAU * (1500 - 7000 * x) * x) * Math.exp(-x * 60));
    poner(t + 0.02, 0.25, 0.12, 0.1, (x) => Math.sin(TAU * 1046 * x) * Math.exp(-x * 18));
  }
  if (cortes.length && dur > 4) [72, 76, 79, 84].forEach((m, i) => marimba(cortes.at(-1) + 0.35 + i * 0.09, m, 0.16, i % 2 ? 0.3 : -0.3));

  let pico = 0.001;
  for (let i = 0; i < N; i++) {
    const g = Math.min(1, i / SR / 0.2) * Math.min(1, (N - i) / SR / 1.3);
    L[i] *= g; R[i] *= g;
    pico = Math.max(pico, Math.abs(L[i]), Math.abs(R[i]));
  }
  const k = Math.min(1.6, 1.25 / pico);
  for (let i = 0; i < N; i++) { L[i] = Math.tanh(L[i] * k) * 0.9; R[i] = Math.tanh(R[i] * k) * 0.9; }
  return { sr: SR, L, R };
}

/** Archivo .wav (16 bits, estéreo). */
export function wav({ sr, L, R }) {
  const n = L.length, b = new ArrayBuffer(44 + n * 4), v = new DataView(b);
  const s = (o, x) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true);
  v.setUint16(32, 4, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, L[i] * 32767, true); v.setInt16(46 + i * 4, R[i] * 32767, true); }
  return new Uint8Array(b);
}
