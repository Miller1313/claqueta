// Medidas y tiempos del video. Lo usan la vista previa (navegador) y el motor (GitHub Actions).

export const MAX_ESCENAS = { 15: 2, 30: 5, 45: 7, 60: 9, 90: 14, 120: 18 };

/** base: cómo se mueve. El color y la letra están en compositor.html. */
export const ESTILOS = {
  tecnologico: { nombre: 'Tecnológico', base: 'tecnologico' }, elegante: { nombre: 'Elegante', base: 'elegante' },
  energico: { nombre: 'Enérgico', base: 'energico' }, minimalista: { nombre: 'Minimalista', base: 'elegante' },
  neon: { nombre: 'Neón', base: 'tecnologico' }, corporativo: { nombre: 'Corporativo', base: 'elegante' },
  retro: { nombre: 'Retro', base: 'energico' }, pastel: { nombre: 'Pastel', base: 'elegante' },
  fiesta: { nombre: 'Fiesta', base: 'energico' }, navidad: { nombre: 'Navidad', base: 'elegante' },
};

/** Tamaño del video y de la pantalla que se graba. */
export function medidas(formato, pantalla) {
  const vertical = formato !== 'horizontal';
  const [W, H] = vertical ? [1080, 1920] : [1920, 1080];
  if (pantalla === 'telefono') return { W, H, vertical, movil: true, vw: 390, vh: 844, escala: 2 };
  return vertical
    ? { W, H, vertical, movil: false, vw: 1024, vh: 1120, escala: 1.5 }
    : { W, H, vertical, movil: false, vw: 1280, vh: 800, escala: 1.5 };
}

/** Reparte la duración entre las partes. clips[i].dur es lo que duró la grabación de la escena i. */
export function planificar(p, clips = []) {
  const D = MAX_ESCENAS[+p.duracion] ? +p.duracion : 30;
  const f = D === 15 ? 0.8 : D === 30 ? 1 : D <= 60 ? 1.2 : 1.35;
  const beneficios = (p.beneficios || []).filter((b) => b && b.trim()).slice(0, 4);
  const escenas = (p.escenas || []).slice(0, MAX_ESCENAS[D]);
  const partes = [];
  if ((p.gancho || '').trim()) partes.push({ tipo: 'gancho', dur: 2.7 * f });
  partes.push({ tipo: 'marca', dur: 2.3 * f });
  const cola = [];
  if (beneficios.length) cola.push({ tipo: 'beneficios', dur: (1.7 + 0.5 * beneficios.length) * f });
  cola.push({ tipo: 'cierre', dur: 3.8 * f });
  const fijo = [...partes, ...cola].reduce((a, x) => a + x.dur, 0);
  const pesos = escenas.map((_, i) => Math.min(7, Math.max(3, clips[i]?.dur || 4)));
  const suma = pesos.reduce((a, x) => a + x, 0) || 1;
  // Pocas escenas: no se estiran más de 9 s, el video queda más corto que lo pedido.
  const libre = D - fijo;
  escenas.forEach((_, i) => partes.push({ tipo: 'escena', i, dur: Math.min(9, (libre * pesos[i]) / suma) }));
  partes.push(...cola);
  let t = 0;
  for (const x of partes) { x.t0 = t; t += x.dur; }
  // Tiempo del video en que cae cada toque, para los efectos de sonido.
  const toques = [];
  for (const x of partes) {
    if (x.tipo !== 'escena') continue;
    const c = clips[x.i];
    x.ritmo = ritmo(c, x.dur);
    for (const q of c?.toques || []) toques.push(x.t0 + ENTRADA + q.t / x.ritmo);
  }
  return { partes, dur: t, toques, beneficios, cortes: partes.slice(1).map((x) => x.t0) };
}

export const ENTRADA = 0.55; // segundos antes de que empiece a moverse la grabación
const ritmo = (c, dur) => (c?.dur ? Math.max(0.85, c.dur / Math.max(0.5, dur - ENTRADA - 0.5)) : 1);
