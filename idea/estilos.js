// Estilos de dibujo. «como» se le explica a la IA; pixel, neón, retro, papel, acuarela y pizarra llevan además un acabado en kit.js.
export const ESTILOS_IDEA = {
  caricatura: { nombre: 'Caricatura', como: 'Dibujos animados: contorno oscuro grueso, colores vivos, formas redondeadas, ojos expresivos.' },
  plano: { nombre: 'Plano moderno', como: 'Ilustración plana moderna: sin contornos, formas geométricas simples, paleta limitada de 5 colores armónicos, sombras largas suaves.' },
  anime: { nombre: 'Anime', como: 'Inspirado en el anime en general: contorno fino, ojos grandes brillantes, sombreado de dos tonos, cielos con degradados intensos y líneas de velocidad en la acción.' },
  tierno: { nombre: 'Tierno infantil', como: 'Para niños pequeños: colores pastel, cabezas grandes, cuerpos regordetes, mejillas rosadas, sin contornos duros.' },
  papel: { nombre: 'Papel recortado', como: 'Papel recortado en capas: siluetas de colores planos sin contorno, cada capa con sombra suave (usa sombra:true en k.pieza), bordes algo irregulares.' },
  acuarela: { nombre: 'Acuarela', como: 'Acuarela: colores suaves translúcidos con degradados y opacidades distintas superpuestas, sin contornos negros, fondos claros.' },
  plastilina: { nombre: 'Plastilina 3D', como: 'Muñecos de plastilina con volumen: degradados radiales que simulan luz desde arriba a la izquierda, brillos blancos suaves, sombras debajo, formas gorditas sin contorno.' },
  pixel: { nombre: 'Pixel art', como: 'Videojuego clásico de píxeles: formas hechas con <rect>, pocos colores saturados, siluetas simples y grandes, porque la imagen final se pixela. Textos grandes con fuente "fuerte".' },
  neon: { nombre: 'Neón', como: 'Luces de neón: fondo casi negro, figuras hechas con líneas brillantes cian, magenta, amarillo o verde y relleno oscuro. Textos con fuente "tecno" y borde:false.' },
  retro: { nombre: 'Retro años 80', como: 'Años 80: atardecer morado y naranja, sol a rayas, cuadrículas en perspectiva, colores magenta y turquesa.' },
  comic: { nombre: 'Cómic', como: 'Cómic: contorno negro muy grueso, colores primarios planos, tramas de puntos, onomatopeyas grandes con k.texto, líneas de acción radiales.' },
  pizarra: { nombre: 'Pizarra', como: 'Dibujado con tiza sobre pizarra verde oscuro: solo líneas claras blancas y de colores pastel con stroke, sin rellenos sólidos, trazos algo irregulares. Textos color tiza con borde:false.' },
  siluetas: { nombre: 'Siluetas', como: 'Siluetas negras a contraluz sobre cielos de colores intensos degradados, con pocos detalles luminosos.' },
};
export const DURACIONES = [[10, '10 segundos'], [15, '15 segundos'], [30, '30 segundos'], [45, '45 segundos'], [60, '1 minuto'], [90, '1 minuto y medio'], [120, '2 minutos'], [180, '3 minutos']];
/** Cuántas escenas lleva un video. Hasta 15 s es una sola. */
export const numEscenas = (dur) => ({ 30: 3, 45: 4, 60: 5, 90: 7, 120: 9, 180: 12 })[dur] || 1;
