// Convierte una idea escrita en una animación: pide el código a la IA, lo prueba y lo corrige.
import { preguntar } from '../ia.js';
import { Animador, dibujoAImagen, TAMANOS } from './animador.js';
import { EJEMPLO } from './ejemplo.js';

const MANUAL = `HERRAMIENTAS (objeto k). Coordenadas en píxeles, y crece hacia abajo, ángulos en grados, tiempos en segundos.
k.W, k.H, k.dur, k.vertical, k.g (contexto canvas 2D normal, para dibujar lo que quieras), k.t (tiempo actual)
k.pieza(id, x, y, {ancho|alto, ancla:'centro'|'abajo'|'arriba', giro, escala, escalaX, escalaY, voltear, opacidad, sombra, pose, posesPorSegundo}) dibuja una pieza; con varias poses las alterna sola
k.parallax(id, {y, ancho|alto, separacion, velocidad, opacidad}) repite una pieza a lo ancho, moviéndose
k.cielo(colorArriba, colorAbajo, {sol:true|{x,y,r,color}, estrellas:true}) | k.nubes({cantidad,color,velocidad,opacidad}) | k.colinas({y,alto,color,velocidad}) | k.ciudad({y,alto,ancho,color,velocidad,ventanas})
k.texto(txt, x, y, {tamano, color, fuente:'divertida'|'fuerte'|'elegante'|'tecno', borde:color|false, alinear, maxAncho, giro, t0, t1, entrada:'rebote'|'subir'|'maquina'|'ninguna'}) aparece en t0 y se va en t1
k.globo(txt, x, y, {t0, t1, tamano, maxAncho}) globo de diálogo con la punta en x,y | k.marcador(numero, {pieza, x, y}) contador de puntos
k.particulas({tipo:'chispas'|'confeti'|'humo', t0, x, y, cantidad, color, fuerza, duracion}) estallido en t0 | k.caida({tipo:'lluvia'|'nieve'|'confeti'|'petalos'|'burbujas', cantidad, color})
k.camara({x, y, zoom, giro}, () => { ... }) dibuja con cámara centrada en x,y | k.temblor(t0, {fuerza, duracion}) devuelve {x,y}
k.tramo(t,a,b) 0..1 lineal | k.suave(t,a,b) | k.frenar(t,a,b) | k.rebote(t,a,b) | k.lerp(a,b,p) | k.limitar(x,a,b) | k.onda(t, vueltasPorSegundo, amplitud) | k.azar(i, serie) 0..1 fijo
k.arco(t, t0, t1, {x,y}, {x,y}, altura) devuelve {x,y,p}, para saltos y lanzamientos
k.corredor({personaje, plataforma, premio, hasta, altoPersonaje, velocidad, tiempoSalto, altoSalto, premiosPorSalto, valor, sueloMin, sueloMax}) personaje que corre y salta entre plataformas recogiendo premios; ya trae sonidos. Devuelve {dibujar(t), puntos(t), posicion(t)}
k.sonido(tipo, t) SOLO en la preparación. Tipos: salto, moneda, pop, golpe, explosion, magia, campana, viento, aplauso`;

const FORMATO = `Responde SOLO con estas etiquetas, sin explicaciones ni bloques de markdown:
<datos>{"titulo":"","musica":{"animo":"alegre|aventura|fiesta|tierna|epica|misterio|calma|ninguna","bpm":120,"melodia":[[72,0.5],[76,0.5]]},"piezas":[{"id":"dinosaurio","nombre":"Dinosaurio","poses":2,"buscar":"palabras para buscar la imagen en español","prompt":"descripción para generar la imagen con IA, con: fondo transparente, sin texto"}]}</datos>
<pieza id="dinosaurio" pose="1"><svg viewBox="0 0 300 300">...</svg></pieza>
<pieza id="dinosaurio" pose="2"><svg viewBox="0 0 300 300">...</svg></pieza>
<codigo>
// preparación
return function dibujar(t) { ... };
</codigo>`;

const REGLAS = `REGLAS
- Las piezas son los personajes y objetos que la persona querrá cambiar por sus fotos: de 2 a 7. El fondo se dibuja con k.cielo, k.nubes, etc., salvo que sea un lugar importante, que también puede ser pieza.
- "id" en minúsculas, sin espacios ni acentos: será el nombre del archivo (dinosaurio.png). Usa de 2 a 4 poses solo para personajes que caminan, corren, vuelan o bailan; en los demás, 1.
- Dibuja cada SVG con cuidado: formas redondeadas, contorno grueso, colores vivos, sombras simples, ojos expresivos. El viewBox debe quedar ajustado al dibujo. Personajes de perfil mirando a la DERECHA. Sin <text>, <image>, <script> ni enlaces.
- El código es JavaScript puro. Toda la animación depende solo de t: no uses Math.random, fechas, temporizadores, variables que se acumulen entre cuadros ni nada de internet o del DOM.
- dibujar(t) pinta el cuadro COMPLETO cada vez, empezando por el fondo. Siempre debe haber movimiento.
- Cuenta una historia corta: entrada que atrape en 2 segundos, desarrollo con acción y un final claro. Usa anticipación, estiramiento, rebotes, partículas y cambios de cámara. Personajes grandes y centrados en la zona visible.
- Los textos en español, cortos y sin tapar a los personajes. Deja libre el 8 % del borde.
- Agrega k.sonido en los momentos importantes, en el mismo segundo en que ocurren.
- "melodia": de 8 a 32 notas [nota MIDI de 60 a 88, duración en tiempos], pegajosa y acorde al ánimo; o [] para una automática. No copies canciones conocidas.
- No uses personajes, logos ni marcas con derechos: crea un diseño original.`;

const modelo = () => `EJEMPLO de <codigo> para «${EJEMPLO.idea}»:\n<codigo>\n${EJEMPLO.codigo}\n</codigo>`;

export function leerRespuesta(t) {
  const sacar = (n) => t.match(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`, 'i'))?.[1];
  const crudo = sacar('datos') || ''; let d;
  try { d = JSON.parse(crudo.slice(crudo.indexOf('{'), crudo.lastIndexOf('}') + 1)); } catch { throw new Error('La respuesta no trae <datos> con JSON válido.'); }
  const codigo = (sacar('codigo') || '').replace(/^\s*```\w*\n?|```\s*$/g, '').trim(); if (!codigo) throw new Error('La respuesta llegó incompleta: falta <codigo>...</codigo>.');
  const svgs = {}; for (const [, at, svg] of t.matchAll(/<pieza\s([^>]*)>\s*(<svg[\s\S]*?<\/svg>)\s*<\/pieza>/gi)) { const id = at.match(/id=["']([^"']+)/)?.[1], n = +(at.match(/pose=["']?(\d+)/)?.[1] || 1); if (id) (svgs[id] ||= [])[n - 1] = svg; }
  const piezas = (Array.isArray(d.piezas) ? d.piezas : []).filter((p) => /^[a-z0-9_-]{1,40}$/i.test(p?.id || '')).slice(0, 12).map((p) => ({ id: p.id, nombre: String(p.nombre || p.id).slice(0, 40), buscar: String(p.buscar || p.nombre || p.id).slice(0, 120), prompt: String(p.prompt || '').slice(0, 600), svg: (svgs[p.id] || []).filter(Boolean).slice(0, 4) })).map((p) => ({ ...p, poses: Math.max(1, p.svg.length) }));
  return { titulo: String(d.titulo || 'Mi animación').slice(0, 60), musica: { animo: d.musica?.animo || 'alegre', bpm: +d.musica?.bpm || 0, melodia: Array.isArray(d.musica?.melodia) ? d.musica.melodia : [] }, piezas, codigo };
}

/** Monta la animación con los dibujos y revisa varios momentos. Lanza un error que la IA puede corregir. */
export async function probar(p, { formato, dur }) {
  const [W, H] = TAMANOS[formato], imgs = {}, a = new Animador();
  for (const z of p.piezas) { if (!z.svg.length) throw new Error(`Falta el dibujo <pieza id="${z.id}">.`); try { imgs[z.id] = await Promise.all(z.svg.map((s) => dibujoAImagen(s, 300))); } catch { throw new Error(`El SVG de la pieza "${z.id}" no es válido.`); } }
  try {
    await a.montar({ codigo: p.codigo, piezas: imgs, W, H, dur });
    const c = new OffscreenCanvas(24, 24).getContext('2d', { willReadFrequently: true }), fotos = [];
    for (const x of [0, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 0.999]) { const b = await a.cuadro(x * dur); c.clearRect(0, 0, 24, 24); c.drawImage(b, 0, 0, 24, 24); b.close(); fotos.push(c.getImageData(0, 0, 24, 24).data.join()); }
    if (new Set(fotos).size < 3) throw new Error('La imagen casi no cambia: falta movimiento o dibujar(t) no pinta nada.');
  } finally { a.cerrar(); }
}

/** idea nueva, o cambio sobre un proyecto existente. */
export async function crearAnimacion({ idea, formato, dur, actual, cambio, avisar, senal }) {
  const [W, H] = TAMANOS[formato];
  const base = `Eres animador experto en canvas 2D. Haces videos cortos de dibujos animados con JavaScript.\nLienzo de ${W}x${H}, ${dur} segundos, 30 cuadros por segundo.\n\n${MANUAL}\n\n${REGLAS}\n\n${modelo()}\n\n${FORMATO}\n\n`;
  const previo = actual && `ANIMACIÓN ACTUAL de «${actual.idea}»:\n<datos>${JSON.stringify({ titulo: actual.titulo, musica: actual.musica, piezas: actual.piezas.map(({ id, nombre, poses, buscar, prompt }) => ({ id, nombre, poses, buscar, prompt })) })}</datos>\n<codigo>\n${actual.codigo}\n</codigo>\n\nCAMBIO QUE PIDE LA PERSONA: ${cambio}\n\nDevuelve la animación completa ya cambiada, con todas las piezas en <datos>. Conserva los id y todo lo que no te pidieron cambiar. Escribe <pieza> solo para piezas nuevas o cuyo dibujo cambie.`;
  let texto = base + (previo || `IDEA DE LA PERSONA: ${idea}`), ia, error;
  for (let i = 0; i < 3; i++) {
    const r = await preguntar(texto, { senal, avisar: (n) => avisar?.(i ? `${n} está corrigiendo un detalle…` : `${n} está ${actual ? 'haciendo el cambio' : 'dibujando y animando tu idea'}…`) }); ia = r.ia;
    try {
      const p = leerRespuesta(r.texto);
      if (actual) for (const z of p.piezas) if (!z.svg.length) { const v = actual.piezas.find((q) => q.id === z.id); if (v) { z.svg = v.svg; z.poses = v.poses; } }
      avisar?.('Probando la animación…'); await probar(p, { formato, dur }); return { ...p, ia };
    } catch (e) { error = e; texto = `${base}${previo || `IDEA DE LA PERSONA: ${idea}`}\n\nTU RESPUESTA ANTERIOR:\n${r.texto.slice(0, 60000)}\n\nFALLÓ CON ESTE ERROR: ${e.message}\nCorrígelo y devuelve la respuesta completa otra vez.`; }
  }
  throw new Error(`La IA no logró una animación que funcione. Prueba con una idea más sencilla o vuelve a intentarlo. (${error.message.slice(0, 160)})`);
}
