// Ejemplo listo: no necesita IA. También le sirve de modelo a la IA.
const dino = (a, b) => `<svg viewBox="0 0 320 300"><g stroke="#1d4a2a" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"><path d="M95 205 Q35 215 12 165 Q50 178 88 140Z" fill="#46b35a"/><path d="${a}" fill="#379449"/><path d="M78 190 Q72 105 150 92 Q158 30 225 28 Q300 30 304 82 Q304 118 262 120 L222 122 Q226 235 150 240 Q90 240 78 190Z" fill="#52c468"/><path d="M200 126 Q204 218 152 228 Q178 180 172 132Z" fill="#d9f5b0" stroke="none"/><path d="${b}" fill="#52c468"/><path d="M208 150 q34 2 40 24" fill="none"/><path d="M238 98 Q272 104 298 92" fill="none"/></g><path d="M84 142 l-20 -20 28 -4z M104 112 l-10 -27 28 10z M140 90 l0 -28 24 18z M164 52 l-4 -26 24 14z" fill="#ff9f43" stroke="#1d4a2a" stroke-width="6" stroke-linejoin="round"/><circle cx="232" cy="62" r="16" fill="#fff" stroke="#1d4a2a" stroke-width="5"/><circle cx="237" cy="63" r="8" fill="#14201a"/><circle cx="286" cy="66" r="4" fill="#1d4a2a"/><circle cx="212" cy="88" r="9" fill="#ff8fa3" opacity=".7"/></svg>`;
const ventanas = Array.from({ length: 24 }, (_, i) => `<rect x="${34 + (i % 3) * 84}" y="${74 + Math.floor(i / 3) * 74}" width="56" height="44" rx="6" fill="${[2, 5, 9, 13, 18].includes(i) ? '#ffe28a' : '#bfe6ff'}"/>`).join('');

export const EJEMPLO = {
  idea: 'Un dinosaurio saltando de edificio en edificio, agarrando monedas, con música animada',
  titulo: 'Dino al rescate',
  formato: 'vertical', dur: 15,
  musica: { animo: 'aventura', bpm: 146, melodia: [] },
  piezas: [
    { id: 'dinosaurio', nombre: 'Dinosaurio', buscar: 'dinosaurio caricatura de perfil png', prompt: 'Dinosaurio verde tierno estilo caricatura, de perfil mirando a la derecha, cuerpo completo, corriendo, contorno grueso, fondo transparente, sin texto', poses: 2,
      svg: [dino('M100 220 L82 278 L118 278 L132 232Z', 'M150 226 L176 276 L212 270 L186 218Z'), dino('M100 220 L70 262 L98 282 L134 234Z', 'M150 226 L150 282 L186 282 L186 218Z')] },
    { id: 'edificio', nombre: 'Edificio', buscar: 'edificio caricatura de frente png', prompt: 'Edificio alto de frente, techo plano, ventanas simétricas, estilo caricatura de colores vivos, ocupa toda la imagen, fondo transparente, sin texto', poses: 1,
      svg: [`<svg viewBox="0 0 280 660"><rect x="10" y="20" width="260" height="650" fill="#ff7f6b" stroke="#7b2f3c" stroke-width="8"/><rect x="4" y="6" width="272" height="42" rx="8" fill="#ffd0a8" stroke="#7b2f3c" stroke-width="8"/>${ventanas}</svg>`] },
    { id: 'moneda', nombre: 'Moneda', buscar: 'moneda de oro caricatura png', prompt: 'Moneda de oro brillante de frente con una estrella en el centro, estilo caricatura, contorno grueso, fondo transparente, sin texto', poses: 1,
      svg: ['<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="54" fill="#ffc928" stroke="#9a5b00" stroke-width="8"/><circle cx="60" cy="60" r="38" fill="none" stroke="#fff0b0" stroke-width="6"/><path d="M60 32l8.500 18 20 2.500-15 13.500 4 20-17.500-10-17.500 10 4-20-15-13.500 20-2.500z" fill="#fff0b0"/></svg>'] },
  ],
  codigo: `// Prepara todo una sola vez
const final = k.dur - 2.6;
const juego = k.corredor({ personaje: 'dinosaurio', plataforma: 'edificio', premio: 'moneda', hasta: final });
k.sonido('viento', 0.1);
k.sonido('magia', final);
k.sonido('aplauso', final + 0.5);

return function dibujar(t) {
  k.cielo('#3aa0ff', '#ffe3c2', { sol: true });
  k.nubes({ cantidad: 6 });
  k.ciudad({ y: k.H, alto: k.H * 0.5, color: '#9cc3f0', velocidad: 60 });
  k.ciudad({ y: k.H, alto: k.H * 0.36, color: '#7aa6e0', velocidad: 130, ancho: k.W * 0.2 });
  juego.dibujar(t);
  k.marcador(juego.puntos(t), { pieza: 'moneda' });
  k.texto('¡Corre, Dino!', k.W / 2, k.H * 0.24, { tamano: 130, color: '#ffe14d', t0: 0.3, t1: 2.4 });
  if (t > final) {
    k.g.fillStyle = 'rgba(20,24,60,' + 0.6 * k.suave(t, final, final + 0.4) + ')';
    k.g.fillRect(0, 0, k.W, k.H);
    k.texto('¡Ganaste ' + juego.puntos(final) + ' monedas!', k.W / 2, k.H * 0.4, { tamano: 130, color: '#ffe14d', t0: final + 0.2 });
    k.pieza('dinosaurio', k.W / 2, k.H * 0.72 - Math.abs(k.onda(t, 1.1, k.H * 0.06)), { alto: k.H * 0.24, ancla: 'abajo' });
    k.caida({ tipo: 'confeti', cantidad: 80, t0: final });
  }
};`,
};
