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

/** Instrumentos que escriben sobre una pista estéreo de dur segundos. */
function taller(dur) {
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

  return { N, L, R, ruido, poner, bombo, palma, plato, bajo, tecla, marimba, pulso, colchon };
}

/** Entrada y salida suaves, y volumen parejo sin saturar. */
function cerrar({ N, L, R }) {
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

export function generar({ dur, tipo = 'pulso', toques = [], cortes = [] }) {
  const T = taller(dur), { N, L, R, ruido, poner, bombo, palma, plato, bajo, tecla, marimba, pulso, colchon } = T;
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

  return cerrar(T);
}

// ── Canciones para el modo de ideas ─────────────────────────────────────
const M7 = { mayor: [0, 2, 4, 7, 9], menor: [0, 3, 5, 7, 10] };
const ANIMOS = {
  alegre: { bpm: 132, tono: 60, modo: 'mayor', grados: [0, 7, 9, 5], bateria: 'saltarina', voz: 'silbido' },
  aventura: { bpm: 146, tono: 57, modo: 'menor', grados: [0, 8, 3, 10], bateria: 'recta', voz: 'consola' },
  fiesta: { bpm: 104, tono: 60, modo: 'mayor', grados: [9, 5, 0, 7], bateria: 'dembow', voz: 'marimba' },
  tierna: { bpm: 84, tono: 65, modo: 'mayor', grados: [0, 9, 5, 7], bateria: null, voz: 'cajita' },
  epica: { bpm: 96, tono: 50, modo: 'menor', grados: [0, 8, 3, 10], bateria: 'tambores', voz: 'cuerda' },
  misterio: { bpm: 78, tono: 52, modo: 'menor', grados: [0, 1, 0, 8], bateria: null, voz: 'cajita' },
  calma: { bpm: 76, tono: 60, modo: 'mayor', grados: [0, 5, 9, 7], bateria: null, voz: 'silbido' },
};
export const NOMBRES_ANIMO = { alegre: 'Alegre', aventura: 'Aventura', fiesta: 'Fiesta', tierna: 'Tierna', epica: 'Épica', misterio: 'Misterio', calma: 'Calma', ninguna: 'Sin música' };

function efectos(T, lista) {
  const { poner, ruido, marimba } = T, sen = (x) => Math.sin(TAU * x);
  const E = {
    salto: (t) => poner(t, 0.24, 0.2, 0, (x) => sen(260 * x + 1500 * x * x) * Math.exp(-x * 6)),
    moneda: (t) => { poner(t, 0.08, 0.16, 0, (x) => Math.sign(sen(988 * x)) * 0.5); poner(t + 0.07, 0.4, 0.16, 0, (x) => Math.sign(sen(1319 * x)) * 0.5 * Math.exp(-x * 9)); },
    pop: (t) => poner(t, 0.1, 0.4, 0, (x) => sen(700 * x - 2400 * x * x) * Math.exp(-x * 35)),
    golpe: (t) => { let y = 0; poner(t, 0.3, 0.7, 0, (x) => { y += 0.2 * (ruido() - y); return (y + sen(70 * x)) * Math.exp(-x * 14); }); },
    explosion: (t) => { let y = 0; poner(t, 1.3, 1.1, 0, (x) => { y += (0.02 + 0.3 * Math.exp(-x * 5)) * (ruido() - y); return y * Math.exp(-x * 3.4); }); },
    magia: (t) => [84, 88, 91, 96, 100].forEach((m, i) => marimba(t + i * 0.06, m, 0.16, i % 2 ? 0.5 : -0.5)),
    campana: (t) => poner(t, 1.6, 0.2, 0, (x) => (sen(1046 * x) + 0.5 * sen(2512 * x)) * Math.exp(-x * 3)),
    viento: (t) => { let y = 0; poner(t, 0.7, 0.6, 0, (x) => { const e = Math.sin(Math.PI * x / 0.7) ** 2; y += (0.03 + 0.15 * e) * (ruido() - y); return y * e; }); },
    aplauso: (t) => { for (let i = 0; i < 45; i++) { const d = Math.abs(ruido()) * 1.6; poner(t + d, 0.05, 0.13, ruido() * 0.7, (x) => ruido() * Math.exp(-x * 80)); } },
  };
  for (const s of lista.slice(0, 400)) E[s.tipo]?.(s.t);
}

/** musica: { animo, bpm, melodia: [[nota MIDI, tiempos], ...] }. propia: { L, R } ya a 44100 Hz. */
export function cancion({ dur, musica = {}, sonidos = [], propia = null }) {
  const A0 = ANIMOS[musica.animo];
  if (!propia && A0 && dur > 45) {
    const bpm = Math.min(180, Math.max(60, +musica.bpm || A0.bpm)), largo = (240 / bpm) * (bpm > 110 ? 16 : 8), b = cancion({ dur: largo + 2, musica, crudo: true }), n = Math.round(largo * SR), N = Math.ceil(dur * SR), L = new Float32Array(N), R = new Float32Array(N);
    for (let a = 0; a < N; a += n) { const m = Math.min(b.L.length, N - a); for (let i = 0; i < m; i++) { L[a + i] += b.L[i]; R[a + i] += b.R[i]; } }
    return cancion({ dur, sonidos, propia: { L, R, nivel: 1 } });
  }
  return componer(...arguments);
}
function componer({ dur, musica = {}, sonidos = [], propia = null, crudo = false }) {
  const T = taller(dur), { N, L, R, poner, bombo, palma, plato, bajo, tecla, marimba, pulso, colchon, ruido } = T;
  const A = ANIMOS[musica.animo];
  if (propia) { const v = propia.nivel ?? 0.75, n = Math.min(N, propia.L.length); for (let i = 0; i < n; i++) { L[i] = propia.L[i] * v; R[i] = propia.R[i] * v; } }
  else if (A) {
    const bpm = Math.min(180, Math.max(60, +musica.bpm || A.bpm)), q = 60 / bpm, compas = 4 * q;
    const esc = M7[A.modo], raiz = A.tono;
    const acorde = (c) => { const g = A.grados[c % 4], r = raiz + g - (g > 6 ? 12 : 0), menor = A.modo === 'menor' ? g === 0 || g === 5 || g === 7 : g === 9 || g === 2 || g === 4; return [r, r + (menor ? 3 : 4), r + 7]; };
    const voz = {
      consola: (t, m, d) => poner(t, d, 0.11, 0, (x) => { const f = hz(m) * (1 + 0.004 * Math.sin(TAU * 6 * x)); return (Math.sin(TAU * f * x) + Math.sin(TAU * 3 * f * x) / 3 + Math.sin(TAU * 5 * f * x) / 5) * Math.min(1, x * 200) * Math.min(1, (d - x) * 40) * (0.6 + 0.4 * Math.exp(-x * 6)); }),
      silbido: (t, m, d) => poner(t, d, 0.17, 0, (x) => Math.sin(TAU * hz(m) * x + 0.12 * Math.sin(TAU * 5.5 * x)) * Math.min(1, x * 40) * Math.min(1, (d - x) * 18)),
      cuerda: (t, m, d) => [0, 0.6, -0.6].forEach((p) => poner(t, d, 0.07, p, (x) => { const w = TAU * hz(m) * (1 + p * 0.004) * x; return (Math.sin(w) + Math.sin(2 * w) / 2 + Math.sin(3 * w) / 3 + Math.sin(4 * w) / 4) * Math.min(1, x * 9) * Math.min(1, (d - x) * 9); })),
      marimba: (t, m) => marimba(t, m, 0.26), cajita: (t, m) => { tecla(t, m, 0.15); marimba(t, m + 12, 0.09, 0.3); },
    }[A.voz];
    // Melodía: la de la IA o una propia con un motivo que se repite.
    let mel = (Array.isArray(musica.melodia) ? musica.melodia : []).filter((n) => Array.isArray(n) && n[1] > 0 && (n[0] === 0 || (n[0] >= 48 && n[0] <= 96))).slice(0, 128).map(([m, d]) => [+m, Math.min(8, +d)]);
    if (mel.reduce((a, n) => a + n[1], 0) < 4) {
      const ritmo = A.bateria === 'dembow' ? [0.75, 0.75, 0.5, 0.5, 0.5, 1] : bpm > 110 ? [0.5, 0.5, 1, 0.5, 0.5, 1] : [1, 0.5, 0.5, 1, 1];
      const forma = [[2, 3, 4, 3, 2, 1], [1, 2, 3, 2, 1, 0], [2, 3, 4, 5, 4, 3], [3, 2, 1, 2, 1, 0]];
      mel = forma.flatMap((f) => ritmo.map((d, i) => { const g = f[i]; return [raiz + 12 + (raiz < 56 ? 12 : 0) + esc[g % 5] + 12 * Math.floor(g / 5), d]; }));
    }
    for (let c = 0, t = 0; t < dur; c++, t += compas) {
      const ac = acorde(c), fin = t + compas >= dur - 0.4 || (crudo && t >= dur - 2.1); if (crudo && t >= dur - 2.05) break;
      ac.forEach((m, i) => colchon(t, m, compas + 0.4, A.voz === 'cuerda' ? 0.07 : 0.035, [-0.5, 0.5, 0][i]));
      if (A.bateria === 'saltarina') for (let i = 0; i < 4; i++) { bajo(t + i * q, ac[i % 2 ? 2 : 0] - 24, q * 0.4, 0.3); ac.forEach((m) => tecla(t + (i + 0.5) * q, m + 12, 0.055)); if (!fin) { i % 2 ? palma(t + i * q, 0.22) : bombo(t + i * q, 0.6); plato(t + (i + 0.5) * q, 0.12); } }
      else if (A.bateria === 'recta') for (let i = 0; i < 8; i++) { bajo(t + i * q / 2, ac[0] - 12 + (i % 2 ? 12 : 0), q * 0.4, 0.24); pulso(t + i * q / 2, ac[i % 3] + 12, q / 2, 0.06, i % 2 ? 0.5 : -0.5); if (!fin) { if (i % 2 === 0) (i % 4 ? palma : bombo)(t + i * q / 2, i % 4 ? 0.24 : 0.7); plato(t + i * q / 2, 0.09); } }
      else if (A.bateria === 'dembow') { [0, 1.5, 2, 3.5].forEach((x) => bajo(t + x * q, ac[0] - 24, q * 0.45)); if (!fin) { for (let i = 0; i < 4; i++) bombo(t + i * q, 0.7); [0.75, 1.5, 2.75, 3.5].forEach((x) => palma(t + x * q, 0.24)); } }
      else if (A.bateria === 'tambores') { bajo(t, ac[0] - 12, compas * 0.9, 0.3); if (!fin) [0, 0.75, 1.5, 2, 3, 3.5].forEach((x, i) => bombo(t + x * q, i % 3 ? 0.55 : 0.95)); }
      else { bajo(t, ac[0] - 12, compas * 0.8, 0.18); [0, 1, 2, 1, 2, 1].forEach((k, i) => tecla(t + i * compas / 6, ac[k] + 12, 0.08, i % 2 ? 0.4 : -0.4)); }
    }
    for (let t = compas * (dur > 12 ? 1 : 0), i = 0; t < dur - (crudo ? 2.05 : 0.3); i++) { const [m, d] = mel[i % mel.length]; if (m) voz(t, m, Math.min(d * q * 0.92, dur - t)); t += d * q; }
    for (const s of sonidos) for (let i = Math.max(0, (s.t * SR) | 0); i < Math.min(N, (s.t + 0.15) * SR); i++) { L[i] *= 0.72; R[i] *= 0.72; }
  }
  if (crudo) return T;
  efectos(T, sonidos);
  return cerrar(T);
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
