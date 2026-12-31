// Lee el guion con la IA y decide qué se ve en cada momento.
import { pedir } from '../idea/guionista.js';
import { dibujoAImagen, TAMANOS } from '../idea/animador.js';
import { NOMBRES_ANIMO } from '../video/musica.js';
import { ubicar } from './texto.js';

const CAMARAS = ['acercar', 'alejar', 'izquierda', 'derecha'], CLIMAS = ['lluvia', 'nieve', 'humo', 'chispas'], EVENTOS = ['impacto', 'destello', 'temblor', 'zoom', 'explosion'], MODOS = ['recorte', 'tarjeta', 'pantalla'];
const objeto = (t) => { try { return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch { throw new Error('La respuesta no es un JSON válido.'); } };
const corto = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const color = (c, d) => (/^#[0-9a-f]{6}$/i.test(c) ? c : d);
export const ficha = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'elemento';

const pedidoPlan = ({ frases, vertical }) => `Eres editor de videos de YouTube en español, de estilo documental con datos curiosos: imágenes que cambian todo el tiempo, suspenso y ritmo.
Te doy un guion ya escrito, con sus frases numeradas. NO cambies el guion: decide qué se VE mientras se narra. El video es ${vertical ? 'vertical' : 'horizontal'}.

REGLAS
- Divide TODO el guion en escenas seguidas, sin saltar frases. Cada escena abarca 1 o 2 frases (3 como máximo) y ocurre en un solo lugar.
- "elementos": cada cosa concreta que se puede ver y que el guion nombra (animales, vehículos, objetos, personas, edificios). Aparecerá en el instante exacto en que se dice "palabra". Pon de 1 a 3 por escena y no te saltes ninguna cosa importante. No pongas ideas abstractas.
- "palabra": cópiala EXACTAMENTE como está escrita en esa frase (una o dos palabras). "frase": el número de la frase donde está.
- Si lo mismo vuelve a salir, usa el mismo "nombre".
- "modo": "recorte" para un objeto, animal o vehículo solo; "tarjeta" para una foto con marco; "pantalla" para algo grande que merece llenar la imagen (un paisaje, una multitud, un suceso).
- "buscar": de 1 a 4 palabras en INGLÉS para encontrarlo en un banco de fotos gratis. Describe algo genérico que se pueda fotografiar.
- "propio": true si es una persona real, un suceso real o un objeto único que un banco de fotos no tendría. En "buscar" pon entonces algo parecido y genérico.
- "prompt": descripción en español para generar esa imagen con IA; en los recortes termina con «fondo transparente, sin texto».
- "clip": true si el fondo se ve mejor en movimiento (mar, tráfico, fuego, gente, animales).
- "textos": solo datos fuertes del guion (cifras, fechas, nombres), de 1 a 4 palabras. Como máximo uno por escena, y no en todas.
- "eventos": golpes de edición en los momentos fuertes: impacto, destello, temblor, zoom, explosion. Úsalos en pocas escenas.
- "clima": lluvia, nieve, humo, chispas o ninguno, solo si el guion lo pide.
- "numero" y "titulo": solo si el guion es una lista o Top y ahí empieza un puesto. Si no, déjalos vacíos.
- "colores": dos colores del cielo o ambiente del lugar, arriba y abajo.

Responde SOLO con este JSON:
{"titulo":"","musica":"misterio|epica|calma|aventura|alegre|tierna","escenas":[{"desde":1,"hasta":2,"numero":"","titulo":"","lugar":"Desierto al atardecer","buscar":"sahara desert sunset","prompt":"","clip":true,"propio":false,"camara":"acercar|alejar|izquierda|derecha","clima":"ninguno","colores":["#2b1b4d","#ff9d5c"],"elementos":[{"palabra":"camello","frase":1,"nombre":"Camello","modo":"recorte","buscar":"camel","prompt":"","propio":false}],"textos":[{"palabra":"1938","frase":2,"texto":"AÑO 1938"}],"eventos":[{"palabra":"cayó","frase":2,"tipo":"impacto"}]}]}

GUION
${frases.map((f, i) => `${i + 1}. ${f.texto}`).join('\n')}`;

/** Convierte la respuesta en escenas y medios. Lanza un error que la IA puede corregir. */
export function armarPlan(d, { frases, palabras }) {
  const lista = (Array.isArray(d.escenas) ? d.escenas : []).filter((e) => +e?.desde > 0).sort((a, b) => a.desde - b.desde); if (!lista.length) throw new Error('Falta "escenas".');
  const medios = {}, medio = (id, x) => (medios[id] ||= { id, nombre: x.nombre, esFondo: !!x.esFondo, buscar: corto(x.buscar || x.nombre, 80), prompt: corto(x.prompt || x.nombre, 500), propio: x.propio === true, modo: x.modo, clip: !!x.clip });
  let sigue = 0, perdidas = [], total = 0;
  const escenas = lista.map((e, n) => {
    const a = sigue, prox = lista[n + 1] ? Math.min(frases.length - 1, Math.max(a, lista[n + 1].desde - 2)) : frases.length - 1; if (a >= frases.length) return null; sigue = prox + 1;
    const desde = frases[a].desde, hasta = frases[prox].hasta, id = `fondo-${n + 1}`;
    medio(id, { nombre: corto(e.lugar || `Fondo ${n + 1}`, 60), esFondo: true, buscar: e.buscar || e.lugar, prompt: e.prompt || e.lugar, propio: e.propio, clip: e.clip, modo: 'pantalla' });
    const lugar = (x) => { const f = frases[x.frase - 1], r = f && f.desde >= desde && f.hasta <= hasta ? ubicar(palabras, x.palabra, f.desde, f.hasta) : -1; return r >= 0 ? r : ubicar(palabras, x.palabra, desde, hasta); };
    const poner = (l, max) => (Array.isArray(l) ? l : []).slice(0, max).map((x) => { total++; const i = lugar(x); if (i < 0) perdidas.push(`"${corto(x.palabra, 40)}" (frase ${x.frase})`); return { ...x, i }; }).filter((x) => x.i >= 0).sort((p, q) => p.i - q.i);
    return {
      desde, hasta, fondo: id, numero: corto(e.numero, 4), titulo: corto(e.titulo, 60), camara: CAMARAS.includes(e.camara) ? e.camara : CAMARAS[n % 4], clima: CLIMAS.includes(e.clima) ? e.clima : '', colores: [color(e.colores?.[0], '#1d2b53'), color(e.colores?.[1], '#6f86b8')],
      elementos: poner(e.elementos, 5).filter((x) => x.nombre).map((x) => { const m = ficha(x.nombre); medio(m, { nombre: corto(x.nombre, 40), buscar: x.buscar, prompt: x.prompt, propio: x.propio, modo: MODOS.includes(x.modo) ? x.modo : 'recorte' }); return { medio: m, i: x.i, ajuste: 0 }; }),
      textos: poner(e.textos, 2).filter((x) => x.texto).map((x) => ({ i: x.i, texto: corto(x.texto, 40) })), eventos: poner(e.eventos, 3).filter((x) => EVENTOS.includes(x.tipo)).map((x) => ({ i: x.i, tipo: x.tipo })),
    };
  }).filter(Boolean);
  if (perdidas.length > 2 && perdidas.length > total * 0.25) throw new Error(`Estas palabras no están en esas frases del guion: ${perdidas.slice(0, 12).join(', ')}. Cópialas exactamente como aparecen.`);
  if (frases.length > 5 && escenas.length < frases.length / 4) throw new Error('Hay muy pocas escenas: cada una debe abarcar 1 o 2 frases.');
  return { titulo: corto(d.titulo, 80) || 'Mi video', animo: NOMBRES_ANIMO[d.musica] ? d.musica : 'misterio', escenas, medios };
}
export const planear = ({ frases, palabras, vertical, senal, avisar }) => pedir({ texto: pedidoPlan({ frases, vertical }), senal, avisar, que: 'leyendo el guion y armando las escenas', revisar: async (t) => armarPlan(objeto(t), { frases, palabras }) });

/** Dibujos para lo que no tiene foto. Va de seis en seis y conserva lo que ya salió bien. */
export async function dibujar(medios, { formato, senal, avisar, alTener }) {
  const [W, H] = TAMANOS[formato], grupos = []; for (let i = 0; i < medios.length; i += 6) grupos.push(medios.slice(i, i + 6)); let error = null;
  for (const [n, g] of grupos.entries()) {
    try {
      await pedir({ senal, avisar, que: `dibujando (${n + 1} de ${grupos.length})`, texto: `Eres ilustrador. Dibuja en SVG estas ${g.length} imágenes para un video documental: realistas dentro de lo posible, con volumen, luces, sombras y degradados, sin contornos negros gruesos.
REGLAS
- Los de tipo FONDO son el lugar vacío, sin personajes: viewBox="0 0 ${W} ${H}", cubriendo todo, con cielo, planos lejanos y primer plano.
- Los de tipo OBJETO van completos, sin fondo, con el viewBox ajustado al dibujo y silueta reconocible de inmediato. Las personas reales, como silueta genérica.
- Sin <text>, <image>, <script>, <foreignObject> ni enlaces. Máximo 40 figuras por dibujo.
Responde SOLO con una etiqueta por dibujo: <dibujo id="..."><svg ...>...</svg></dibujo>

${g.map((m) => `- id="${m.id}" ${m.esFondo ? 'FONDO' : 'OBJETO'}: ${m.nombre}. ${m.prompt.slice(0, 200)}`).join('\n')}`,
        revisar: async (t) => {
          for (const [, id, svg] of t.matchAll(/<dibujo\s+id=["']([^"']+)["'][^>]*>\s*(<svg[\s\S]*?<\/svg>)/gi)) { const m = g.find((x) => x.id === id); if (!m || m.svg) continue; try { (await dibujoAImagen(svg, 200)).close(); m.svg = svg; alTener?.(m); } catch { /* se pide otra vez */ } }
          const faltan = g.filter((m) => !m.svg); if (faltan.length) throw new Error(`Faltan o no son SVG válidos: ${faltan.map((m) => m.id).join(', ')}. Devuelve solo esos.`); return {};
        } });
    } catch (e) { if (senal?.aborted) throw e; error = e; }
  }
  if (error) throw error;
}
