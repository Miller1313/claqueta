import { unir } from './animador.js';
const avion = (a) => `<svg viewBox="0 0 420 230"><g stroke="#1f3558" stroke-width="7" stroke-linejoin="round"><path d="M190 22 L230 22 L222 92 L198 92Z" fill="#ff5d4d"/><path d="M130 78 L290 78 L284 96 L136 96Z" fill="#ffffff"/><path d="M10 ${132 - a} L178 118 L178 152 L14 ${146 - a}Z M410 ${132 + a} L242 118 L242 152 L406 ${146 + a}Z" fill="#dfeaf7"/><ellipse cx="210" cy="140" rx="52" ry="54" fill="#ffffff"/><circle cx="112" cy="162" r="22" fill="#ff5d4d"/><circle cx="308" cy="162" r="22" fill="#ff5d4d"/><circle cx="112" cy="162" r="10" fill="#41597e"/><circle cx="308" cy="162" r="10" fill="#41597e"/><circle cx="210" cy="146" r="20" fill="#41597e"/></g></svg>`;
const ventanas = Array.from({ length: 30 }, (_, i) => `<rect x="${26 + (i % 3) * 58}" y="${44 + Math.floor(i / 3) * 46}" width="36" height="28" fill="${i % 4 === 1 ? '#ffe28a' : '#a9d3f5'}"/>`).join('');
const escenas = [
  { dur: 10, que: 'El avión vuela tranquilo entre nubes, sin nada más a la vista', codigo: `k.sonido('viento', 0.2);
return function dibujar(t) {
  k.cielo('#3f9dff', '#e6f6ff');
  k.vuelo('nube', { flota: true, lados: false, cantidad: 12, apertura: 0.3, alto: k.H * 0.07, velocidad: 1.1 });
  const y = k.H * 0.56 + k.onda(t, 0.35, k.H * 0.015) - (1 - k.frenar(t, 0, 1.6)) * k.H * -0.6;
  k.pieza('avion', k.W / 2 + k.onda(t, 0.18, k.W * 0.1), y, { ancho: Math.min(k.W * 0.62, k.H * 0.7), giro: k.onda(t, 0.18, 7, 1.5) });
  k.texto('Sobre las nubes', k.W / 2, k.H * 0.2, { tamano: 120, t0: 1, t1: 4.5, entrada: 'subir' });
};` },
  { dur: 10, que: 'Baja un poco, aparecen edificios de frente y los esquiva', codigo: `k.sonido('campana', 0.8); k.sonido('viento', 2.6); k.sonido('viento', 5.0); k.sonido('viento', 7.4);
return function dibujar(t) {
  const lado = k.suave(t, 2, 3.2) - 2 * k.suave(t, 4.4, 5.8) + 2 * k.suave(t, 6.8, 8.2) - k.suave(t, 8.8, 9.6);
  const antes = k.suave(t - 0.25, 2, 3.2) - 2 * k.suave(t - 0.25, 4.4, 5.8) + 2 * k.suave(t - 0.25, 6.8, 8.2) - k.suave(t - 0.25, 8.8, 9.6);
  k.camara({ x: k.W / 2, y: k.H / 2, giro: lado * -5, zoom: 1.14 }, () => {
    k.cielo('#5aa9f5', '#ffe9cf', { sol: true });
    k.ciudad({ y: k.H * 0.56, alto: k.H * 0.12, color: '#a9c2e6', velocidad: 0, ancho: k.W * 0.08 });
    k.g.fillStyle = '#7d8fa8'; k.g.fillRect(-k.W, k.H * 0.55, k.W * 3, k.H);
    k.vuelo('edificio', { x: k.W / 2 - lado * k.W * 0.12, horizonte: k.H * 0.52, cantidad: 18, alto: k.H * 0.17, apertura: 0.2, velocidad: 1.6 });
  });
  k.pieza('avion', k.W / 2 + lado * k.W * 0.2, k.H * 0.6 + k.onda(t, 0.8, k.H * 0.008), { ancho: Math.min(k.W * 0.52, k.H * 0.6), giro: (lado - antes) * 60 });
  k.texto('¡Cuidado!', k.W / 2, k.H * 0.2, { tamano: 150, color: '#ff5a4d', borde: '#fff', t0: 0.8, t1: 2.6 });
};` },
  { dur: 10, que: 'Deja la ciudad atrás y queda frente a un bosque al atardecer', codigo: `k.sonido('magia', 1.2);
return function dibujar(t) {
  k.cielo('#4b2a7b', '#ffb067', { sol: { x: k.W / 2, y: k.H * 0.44, r: k.W * 0.15, color: '#ffe08a' } });
  k.nubes({ cantidad: 4, color: '#ff9a8a', opacidad: 0.5, velocidad: 12 });
  k.colinas({ y: k.H * 0.52, alto: k.H * 0.03, color: '#6b3f7f', velocidad: 6 });
  k.g.fillStyle = '#2f5a45'; k.g.fillRect(0, k.H * 0.54, k.W, k.H);
  k.vuelo('arbol', { horizonte: k.H * 0.525, cantidad: 40, alto: k.H * 0.055, apertura: 0.24, velocidad: 0.8 });
  const p = k.suave(t, 5, 10);
  k.pieza('avion', k.W / 2 + k.onda(t, 0.15, k.W * 0.05), k.lerp(k.H * 0.62, k.H * 0.44, p), { ancho: Math.min(k.W * 0.55, k.H * 0.6) * (1 - 0.72 * p), giro: k.onda(t, 0.15, 5, 1.5) });
  k.texto('Y al final, la calma', k.W / 2, k.H * 0.2, { tamano: 115, color: '#fff1d6', t0: 2.5, entrada: 'subir' });
};` },
];
export const EJEMPLO2 = {
  idea: 'Un avión volando entre nubes, baja, esquiva edificios y termina frente a un bosque al atardecer', titulo: 'Vuelo al atardecer',
  formato: 'vertical', dur: 30, estilo: 'plano', musica: { animo: 'epica', bpm: 96, melodia: [] }, escenas, codigo: unir(escenas),
  piezas: [
    { id: 'avion', nombre: 'Avión', buscar: 'avión visto desde atrás png', prompt: 'Avión de pasajeros blanco y rojo visto desde atrás, volando, centrado, ilustración plana, fondo transparente, sin texto', poses: 1, svg: [avion(4)] },
    { id: 'nube', nombre: 'Nube', buscar: 'nube blanca png', prompt: 'Nube blanca esponjosa, ilustración plana, fondo transparente, sin texto', poses: 1, svg: ['<svg viewBox="0 0 300 160"><path d="M60 150a50 50 0 0 1-4-99A70 70 0 0 1 188 36a48 48 0 0 1 68 34 41 41 0 0 1-10 80Z" fill="#fff"/><path d="M60 150a50 50 0 0 1-46-32q60 22 130 12t126-22a41 41 0 0 1-24 42Z" fill="#d3e7f8"/></svg>'] },
    { id: 'edificio', nombre: 'Edificio', buscar: 'edificio alto de frente png', prompt: 'Rascacielos de frente con techo plano, ilustración plana, fondo transparente, sin texto', poses: 3, svg: ['#4f6fae', '#e07a5f', '#3d8f8a'].map((c) => `<svg viewBox="0 0 200 520"><rect y="20" width="200" height="500" fill="${c}"/><rect x="150" y="20" width="50" height="500" fill="#000" opacity=".16"/><rect x="60" width="80" height="22" fill="${c}"/>${ventanas}</svg>`) },
    { id: 'arbol', nombre: 'Árbol', buscar: 'pino png', prompt: 'Pino verde, ilustración plana, fondo transparente, sin texto', poses: 2, svg: ['#2f7d55', '#25664a'].map((c) => `<svg viewBox="0 0 160 260"><rect x="68" y="210" width="24" height="50" fill="#5d3a2a"/><path d="M80 0L132 90H110L150 160H122L160 222H0L38 160H10L50 90H28Z" fill="${c}"/><path d="M80 0L132 90H110L150 160H122L160 222H80Z" fill="#000" opacity=".14"/></svg>`) },
  ],
};
