// Convierte una idea escrita en una animación: pide el código a la IA, lo prueba y lo corrige.
import { preguntar } from '../ia.js';
import { Animador, dibujoAImagen, unir, TAMANOS } from './animador.js';
import { ESTILOS_IDEA, numEscenas } from './estilos.js';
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
k.vuelo(id, {cantidad, velocidad, horizonte, alto, apertura, x, flota:true para nubes, lados:false para que pasen por el centro}) objetos que vienen de FRENTE hacia la cámara con profundidad (volar, manejar o viajar hacia adelante)
k.sonido(tipo, t) SOLO en la preparación. Tipos: salto, moneda, pop, golpe, explosion, magia, campana, viento, aplauso`;

const DATOS = `"piezas":[{"id":"dinosaurio","nombre":"Dinosaurio","poses":2,"buscar":"palabras para buscar la imagen en español","prompt":"descripción para generar la imagen con IA, con: fondo transparente, sin texto"}]`;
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
- Dibuja cada SVG con cuidado y en el ESTILO pedido. El viewBox debe quedar ajustado al dibujo. Personajes de perfil mirando a la DERECHA, salvo que la escena sea de frente o vista desde atrás. Sin <text>, <image>, <script> ni enlaces.
- El código es JavaScript puro. Toda la animación depende solo de t: no uses Math.random, fechas, temporizadores, variables que se acumulen entre cuadros ni nada de internet o del DOM.
- dibujar(t) pinta el cuadro COMPLETO cada vez, empezando por el fondo. Siempre debe haber movimiento.
- Cuenta una historia corta: entrada que atrape en 2 segundos, desarrollo con acción y un final claro. Usa anticipación, estiramiento, rebotes, partículas y cambios de cámara. Personajes grandes y centrados en la zona visible.
- Los textos en español, cortos y sin tapar a los personajes. Deja libre el 8 % del borde.
- Agrega k.sonido en los momentos importantes, en el mismo segundo en que ocurren.
- "melodia": de 8 a 32 notas [nota MIDI de 60 a 88, duración en tiempos], pegajosa y acorde al ánimo; o [] para una automática. No copies canciones conocidas.
- No uses personajes, logos ni marcas con derechos: crea un diseño original.`;

const modelo = () => `EJEMPLO de <codigo> para «${EJEMPLO.idea}»:\n<codigo>\n${EJEMPLO.codigo}\n</codigo>`;

const sacar = (t, n) => t.match(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`, 'i'))?.[1];
function leerDatos(t) { const c = sacar(t, 'datos') || ''; try { return JSON.parse(c.slice(c.indexOf('{'), c.lastIndexOf('}') + 1)); } catch { throw new Error('La respuesta no trae <datos> con JSON válido.'); } }
function leerCodigo(t) { const c = (sacar(t, 'codigo') || '').replace(/^\s*```\w*\n?|```\s*$/g, '').trim(); if (!c) throw new Error('La respuesta llegó incompleta: falta <codigo>...</codigo>.'); return c; }
function leerPiezas(t, d) {
  const svgs = {}; for (const [, at, svg] of t.matchAll(/<pieza\s([^>]*)>\s*(<svg[\s\S]*?<\/svg>)\s*<\/pieza>/gi)) { const id = at.match(/id=["']([^"']+)/)?.[1], n = +(at.match(/pose=["']?(\d+)/)?.[1] || 1); if (id) (svgs[id] ||= [])[n - 1] = svg; }
  return (Array.isArray(d.piezas) ? d.piezas : []).filter((p) => /^[a-z0-9_-]{1,40}$/i.test(p?.id || '')).slice(0, 14).map((p) => ({ id: p.id, nombre: String(p.nombre || p.id).slice(0, 40), buscar: String(p.buscar || p.nombre || p.id).slice(0, 120), prompt: String(p.prompt || '').slice(0, 600), svg: (svgs[p.id] || []).filter(Boolean).slice(0, 4) })).map((p) => ({ ...p, poses: Math.max(1, p.svg.length) }));
}
const leerCabeza = (t) => { const d = leerDatos(t); return { d, titulo: String(d.titulo || 'Mi animación').slice(0, 60), musica: { animo: d.musica?.animo || 'alegre', bpm: +d.musica?.bpm || 0, melodia: Array.isArray(d.musica?.melodia) ? d.musica.melodia : [] }, piezas: leerPiezas(t, d) }; };
/** Si un cambio no trae el dibujo de una pieza, se conserva el que tenía. */
const conservar = (piezas, actual) => { for (const z of piezas) if (!z.svg.length) { const v = actual?.piezas.find((q) => q.id === z.id); if (v) { z.svg = v.svg; z.poses = v.poses; } } return piezas; };

/** Monta la animación con los dibujos y revisa varios momentos. Lanza un error que la IA puede corregir. */
async function dibujos(piezas) {
  const imgs = {}; if (!piezas.length) throw new Error('Falta la lista de piezas en <datos>.');
  for (const z of piezas) { if (!z.svg.length) throw new Error(`Falta el dibujo <pieza id="${z.id}">.`); try { imgs[z.id] = await Promise.all(z.svg.map((s) => dibujoAImagen(s, 300))); } catch { throw new Error(`El SVG de la pieza "${z.id}" no es válido.`); } }
  return imgs;
}
async function probar(p, { formato, dur }) {
  const [W, H] = TAMANOS[formato], imgs = await dibujos(p.piezas), a = new Animador();
  try {
    await a.montar({ codigo: p.codigo, piezas: imgs, W, H, dur });
    const c = new OffscreenCanvas(24, 24).getContext('2d', { willReadFrequently: true }), fotos = [];
    for (const x of [0, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 0.999]) { const b = await a.cuadro(x * dur); c.clearRect(0, 0, 24, 24); c.drawImage(b, 0, 0, 24, 24); b.close(); fotos.push(c.getImageData(0, 0, 24, 24).data.join()); }
    if (new Set(fotos).size < 3) throw new Error('La imagen casi no cambia: falta movimiento o dibujar(t) no pinta nada.');
  } finally { a.cerrar(); }
}

/** Pide algo a la IA y, si no funciona, le devuelve el error para que lo corrija. */
export async function pedir({ texto, revisar, senal, avisar, que }) {
  let pedido = texto, error;
  for (let i = 0; i < 3; i++) {
    let nombre = ''; const r = await preguntar(pedido, { senal, avisar: (n) => { nombre = n; avisar?.(i ? `${n} está corrigiendo un detalle…` : `${n} está ${que}…`); }, llega: (n, corte) => avisar?.(corte ? `Se cortó la conexión, reintentando con ${nombre}…` : `${nombre} está ${i ? 'corrigiendo un detalle' : que}…${n > 200 ? ` (${n.toLocaleString('es')} letras)` : ''}`) });
    try { avisar?.('Probando…'); return { ...(await revisar(r.texto)), ia: r.ia }; } catch (e) { error = e; pedido = `${texto}\n\nTU RESPUESTA ANTERIOR:\n${r.texto.slice(0, 60000)}\n\nFALLÓ CON ESTE ERROR: ${e.message}\nCorrígelo y devuelve la respuesta completa otra vez.`; }
  }
  throw new Error(`La IA no logró que funcionara. Toca otra vez para reintentar, o prueba con una idea más sencilla. (${error.message.slice(0, 160)})`);
}
const intro = (formato, dur, estilo) => { const [W, H] = TAMANOS[formato]; return `Eres animador experto en canvas 2D. Haces videos de dibujos animados con JavaScript.\nLienzo de ${W}x${H}, 30 cuadros por segundo, ${dur} segundos.\nESTILO DE TODO EL VIDEO: ${(ESTILOS_IDEA[estilo] || ESTILOS_IDEA.caricatura).como}\n`; };
const listaPiezas = (l) => l.map((z) => `- ${z.id}: ${z.nombre}, ${z.poses} ${z.poses > 1 ? 'poses' : 'pose'}. ${z.prompt.slice(0, 160)}`).join('\n');

const pedidoGuion = ({ idea, formato, dur, estilo, n, actual, cambio }) => `${intro(formato, dur, estilo)}
Prepara el guion y los dibujos de un video de ${dur} segundos dividido en ${n} escenas. NO escribas código de animación todavía.

REGLAS
${REGLAS.split('\n').filter((l) => /^- (Las piezas|"id"|Dibuja|"melodia"|No uses personajes)/.test(l)).join('\n')}
- Cuenta una historia que avance: cada escena debe tener una acción distinta y clara, con un inicio que atrape y un final. Los segundos de las escenas deben sumar ${dur}; cada una entre 6 y 20.
- "que" describe la escena en 2 o 3 frases: lugar, fondo, colores del cielo, qué hace cada pieza, movimiento de cámara, texto en pantalla si lleva y cómo termina.

Responde SOLO con estas etiquetas:
<datos>{"titulo":"","musica":{"animo":"alegre|aventura|fiesta|tierna|epica|misterio|calma|ninguna","bpm":120,"melodia":[[72,0.5]]},${DATOS},"escenas":[{"dur":10,"que":""}]}</datos>
<pieza id="dinosaurio" pose="1"><svg viewBox="0 0 300 300">...</svg></pieza>

${actual ? `GUION ACTUAL de «${actual.idea}»:\n<datos>${JSON.stringify({ titulo: actual.titulo, musica: actual.musica, piezas: actual.piezas.map(({ id, nombre, poses, buscar, prompt }) => ({ id, nombre, poses, buscar, prompt })), escenas: actual.escenas.map(({ dur, que }) => ({ dur, que })) })}</datos>\nCAMBIO QUE PIDE LA PERSONA: ${cambio}\nDevuelve el guion completo ya cambiado, con el mismo número de escenas, conservando los id y lo que no te pidieron cambiar. Escribe <pieza> solo para piezas nuevas o cuyo dibujo cambie.` : `IDEA DE LA PERSONA: ${idea}`}`;

const pedidoEscena = ({ g, i, idea, formato, estilo, previo, cambio }) => `${intro(formato, g.escenas[i].dur, estilo)}
${MANUAL}

REGLAS
${REGLAS.split('\n').filter((l) => !/^- (Las piezas|"id"|Dibuja|"melodia"|No uses personajes|Cuenta una)/.test(l)).join('\n')}
- Escribe SOLO la escena ${i + 1} de ${g.escenas.length}. El tiempo t va de 0 a ${g.escenas[i].dur}; k.dur vale ${g.escenas[i].dur}. Las transiciones entre escenas ya están hechas.
- Usa anticipación, estiramiento, rebotes, partículas y cambios de cámara. Personajes grandes y centrados en la zona visible.

${modelo()}

VIDEO: ${idea}
ESCENAS:
${g.escenas.map((e, j) => `${j + 1}. (${e.dur} s) ${e.que}${j === i ? '   <<< ESTA' : ''}`).join('\n')}
PIEZAS DISPONIBLES (usa estos id exactos, no inventes otros):
${listaPiezas(g.piezas)}
${previo ? `\nCÓDIGO ACTUAL DE ESTA ESCENA:\n<codigo>\n${previo}\n</codigo>\nCAMBIO QUE PIDE LA PERSONA: ${cambio}\nSi el cambio no afecta a esta escena, devuélvela igual.\n` : ''}
Responde SOLO con:
<codigo>
// preparación
return function dibujar(t) { ... };
</codigo>`;

/** Segundos exactos: las escenas siempre suman lo pedido. */
function repartir(l, dur, n) {
  const e = (Array.isArray(l) ? l : []).filter((x) => x?.que).slice(0, n + 2).map((x) => ({ que: String(x.que).slice(0, 900), dur: Math.min(30, Math.max(4, +x.dur || dur / n)) }));
  if (e.length < 2) throw new Error('Faltan las escenas en <datos>: "escenas":[{"dur":10,"que":"..."}].');
  const k = dur / e.reduce((a, x) => a + x.dur, 0); let s = 0; e.forEach((x, i) => { x.dur = i === e.length - 1 ? +(dur - s).toFixed(1) : +(x.dur * k).toFixed(1); s += x.dur; }); return e;
}

let pendiente = null; // si se corta a mitad de un video largo, al reintentar sigue desde ahí

/** idea nueva, o cambio sobre un proyecto existente. parte: número de escena a cambiar, o null para todo. */
export async function crearAnimacion({ idea, formato, dur, estilo = 'caricatura', actual, cambio, parte = null, avisar, senal }) {
  if (actual?.escenas ? parte != null : false) {
    const g = { piezas: actual.piezas, escenas: actual.escenas }, e = g.escenas[parte];
    const r = await pedir({ texto: pedidoEscena({ g, i: parte, idea: actual.idea, formato, estilo, previo: e.codigo, cambio }), senal, avisar, que: `cambiando la escena ${parte + 1}`, revisar: async (t) => { const codigo = leerCodigo(t); await probar({ piezas: g.piezas, codigo }, { formato, dur: e.dur }); return { codigo }; } });
    const escenas = g.escenas.map((x, j) => (j === parte ? { ...x, codigo: r.codigo } : x)); return { ...actual, escenas, codigo: unir(escenas), ia: r.ia };
  }
  const n = actual ? actual.escenas?.length || 1 : numEscenas(dur);
  if (n === 1) {
    const base = `${intro(formato, dur, estilo)}\n${MANUAL}\n\n${REGLAS}\n\n${modelo()}\n\n${FORMATO}\n\n`;
    const texto = base + (actual ? `ANIMACIÓN ACTUAL de «${actual.idea}»:\n<datos>${JSON.stringify({ titulo: actual.titulo, musica: actual.musica, piezas: actual.piezas.map(({ id, nombre, poses, buscar, prompt }) => ({ id, nombre, poses, buscar, prompt })) })}</datos>\n<codigo>\n${actual.codigo}\n</codigo>\n\nCAMBIO QUE PIDE LA PERSONA: ${cambio}\n\nDevuelve la animación completa ya cambiada, con todas las piezas en <datos>. Conserva los id y todo lo que no te pidieron cambiar. Escribe <pieza> solo para piezas nuevas o cuyo dibujo cambie.` : `IDEA DE LA PERSONA: ${idea}`);
    return pedir({ texto, senal, avisar, que: actual ? 'haciendo el cambio' : 'dibujando y animando tu idea', revisar: async (t) => { const { titulo, musica, piezas } = leerCabeza(t), p = { titulo, musica, piezas: conservar(piezas, actual), codigo: leerCodigo(t) }; await probar(p, { formato, dur }); return p; } });
  }
  const clave = JSON.stringify([idea, formato, dur, estilo, actual?.codigo, cambio]);
  if (pendiente?.clave !== clave) {
    const g = await pedir({ texto: pedidoGuion({ idea, formato, dur, estilo, n, actual, cambio }), senal, avisar, que: `escribiendo la historia y dibujando (paso 1 de ${n + 1})`, revisar: async (t) => { const c = leerCabeza(t), piezas = conservar(c.piezas, actual); await dibujos(piezas); return { titulo: c.titulo, musica: c.musica, piezas, escenas: repartir(c.d.escenas, dur, n) }; } });
    pendiente = { clave, g };
  }
  const { g } = pendiente;
  for (const [i, e] of g.escenas.entries()) {
    if (e.codigo) continue;
    const r = await pedir({ texto: pedidoEscena({ g, i, idea: actual?.idea || idea, formato, estilo, previo: actual?.escenas[i]?.codigo, cambio }), senal, avisar, que: `animando la escena ${i + 1} de ${g.escenas.length}`, revisar: async (t) => { const codigo = leerCodigo(t); await probar({ piezas: g.piezas, codigo }, { formato, dur: e.dur }); return { codigo }; } });
    e.codigo = r.codigo;
  }
  pendiente = null; return { ...g, codigo: unir(g.escenas) };
}
