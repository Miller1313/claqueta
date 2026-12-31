// Pantalla «Crear desde una idea».
import { $, $$, crear, boton, opciones, almacen, avisar, fichaVideo, nombreArchivo, reloj, enTaller } from '../util.js';
import { hayIA } from '../ia.js';
import { NOMBRES_ANIMO } from '../video/musica.js';
import { Animador, dibujoAImagen, TAMANOS } from './animador.js';
import { crearAnimacion } from './guionista.js';
import { exportar } from './exportar.js';
import { EJEMPLO } from './ejemplo.js';
import { EJEMPLO2 } from './ejemplo2.js';
import { ESTILOS_IDEA, DURACIONES, numEscenas } from './estilos.js';

let nueva = { idea: '', formato: 'vertical', dur: 15, estilo: 'caricatura' };
let P = null;            // proyecto: ejemplo o respuesta de la IA + { fotos: { id: [{blob, fondo, circulo, voltear}] }, propia: Blob }
let atras = null, ocupado = false, cancelar = null, tab = 'piezas';
const anim = new Animador(), cine = $('#cine'), g = cine.getContext('2d'), sonido = new Audio();
let listo = false, pista = null, corriendo = false, pos = 0, version = 0, abiertas = new Set();

opciones($('#iFormato'), [['vertical', 'Vertical'], ['horizontal', 'Horizontal'], ['cuadrado', 'Cuadrado']], () => nueva.formato, (v) => { nueva.formato = v; });
const lista = (id, ops, v) => $(id).replaceChildren(...ops.map(([k, t]) => crear('option', { value: k, textContent: t, selected: k === v })));
lista('#iDur', DURACIONES, 15); lista('#iEstilo', Object.entries(ESTILOS_IDEA).map(([k, e]) => [k, e.nombre]), 'caricatura');
const notaDur = () => { const n = numEscenas(nueva.dur); $('#durNota').textContent = n > 1 ? `La IA lo arma en ${n} escenas, una por una. Puede tardar varios minutos y usa ${n + 1} consultas o más.` : ''; };
$('#iDur').onchange = (e) => { nueva.dur = +e.target.value; notaDur(); }; $('#iEstilo').onchange = (e) => { nueva.estilo = e.target.value; };
const pintarAnimo = opciones($('#iAnimo'), Object.entries(NOMBRES_ANIMO), () => (P?.propia ? '' : P?.musica.animo), (v) => { P.propia = null; if (P.musica.animo !== v) P.musica = { ...P.musica, animo: v, bpm: 0, melodia: [] }; notaCancion(); cambioSonido(); });

const guardar = () => almacen.poner('varios', P, 'idea').catch((e) => avisar(e.message));
const decir = (el, t, mal) => { el.className = mal ? 'mal' : 'nota'; el.textContent = t; };

// ── Imágenes de las piezas ──────────────────────────────────────────────
/** Vuelve transparente el color liso que toca los bordes de la foto. */
function sinFondo(c) {
  const g = c.getContext('2d'), { width: W, height: H } = c, im = g.getImageData(0, 0, W, H), d = im.data, orilla = [];
  for (let x = 0; x < W; x += 2) orilla.push(x, x + (H - 1) * W); for (let y = 0; y < H; y += 2) orilla.push(y * W, y * W + W - 1);
  if (orilla.filter((i) => d[i * 4 + 3] < 20).length > orilla.length * 0.3) return; // ya es transparente
  const cuenta = {}; for (const i of orilla) { const k = [0, 1, 2].map((n) => d[i * 4 + n] >> 4).join(); (cuenta[k] ||= [0, 0, 0, 0])[3]++; for (let n = 0; n < 3; n++) cuenta[k][n] += d[i * 4 + n]; }
  const m = Object.values(cuenta).sort((a, b) => b[3] - a[3])[0], f = [m[0] / m[3], m[1] / m[3], m[2] / m[3]];
  const dist = (i) => Math.hypot(d[i * 4] - f[0], d[i * 4 + 1] - f[1], d[i * 4 + 2] - f[2]), visto = new Uint8Array(W * H), pila = orilla.filter((i) => dist(i) < 46);
  for (const i of pila) visto[i] = 1;
  while (pila.length) { const i = pila.pop(), x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !visto[j] && dist(j) < 46) { visto[j] = 1; pila.push(j); } }
  for (let i = 0; i < W * H; i++) if (visto[i]) d[i * 4 + 3] = 0; else { const x = i % W; if ((x && visto[i - 1]) || (x < W - 1 && visto[i + 1]) || visto[i - W] || visto[i + W]) d[i * 4 + 3] *= 0.5; }
  g.putImageData(im, 0, 0);
}
/** Quita los bordes vacíos para que la pieza conserve su tamaño en la animación. */
function recortar(c) {
  const { width: W, height: H } = c, d = c.getContext('2d').getImageData(0, 0, W, H).data; let a = W, b = H, x2 = -1, y2 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 12) { if (x < a) a = x; if (x > x2) x2 = x; if (y < b) b = y; if (y > y2) y2 = y; }
  if (x2 < 0) return c; const r = crear('canvas', { width: x2 - a + 1, height: y2 - b + 1 }); r.getContext('2d').drawImage(c, -a, -b); return r;
}
async function fotoAImagen(f) {
  const b = await createImageBitmap(f.blob, { imageOrientation: 'from-image' }).catch(() => { throw new Error('No se pudo leer esa imagen. Usa PNG, JPG o WebP.'); });
  const k = Math.min(1, 1000 / Math.max(b.width, b.height)), lado = Math.min(b.width, b.height);
  let c = f.circulo ? crear('canvas', { width: Math.round(lado * k), height: Math.round(lado * k) }) : crear('canvas', { width: Math.max(1, Math.round(b.width * k)), height: Math.max(1, Math.round(b.height * k)) });
  const x = c.getContext('2d', { willReadFrequently: true });
  if (f.voltear) { x.translate(c.width, 0); x.scale(-1, 1); }
  if (f.circulo) { x.beginPath(); x.arc(c.width / 2, c.width / 2, c.width / 2, 0, 7); x.clip(); x.drawImage(b, (b.width - lado) / 2, (b.height - lado) / 3, lado, lado, 0, 0, c.width, c.width); } else x.drawImage(b, 0, 0, c.width, c.height);
  b.close(); if (f.fondo && !f.circulo) { sinFondo(c); c = recortar(c); } return createImageBitmap(c);
}
async function imagenes() {
  const r = {};
  for (const z of P.piezas) { const fs = (P.fotos[z.id] || []).filter(Boolean); r[z.id] = await Promise.all(fs.length ? fs.map(fotoAImagen) : z.svg.map((s) => dibujoAImagen(s))); }
  return r;
}

// ── Vista previa ────────────────────────────────────────────────────────
async function montar(enPos) {
  const v = ++version; parar(); listo = false; const [W, H] = TAMANOS[P.formato]; cine.width = W; cine.height = H;
  await anim.montar({ codigo: P.codigo, piezas: await imagenes(), W, H, dur: P.dur, estilo: P.estilo }); if (v !== version) return;
  listo = true; pista = null; pos = enPos ?? Math.min(pos, P.dur - 0.05); await mostrar();
}
const remontar = () => montar().catch((e) => { if (!/reemplazada/.test(e.message)) avisar(e.message); });
async function mostrar() { if (!listo) return; const b = await anim.cuadro(Math.min(pos, P.dur - 0.001)); g.clearRect(0, 0, cine.width, cine.height); g.drawImage(b, 0, 0); b.close(); $('#iLinea').value = (pos / P.dur) * 1000; $('#iReloj').textContent = reloj(pos); }
function parar() { corriendo = false; sonido.pause(); $('#iPlay').textContent = 'Reproducir'; }
function cambioSonido() { pista = null; parar(); guardar(); }
async function audio() {
  if (pista) return pista; let propia = null;
  if (P.propia) { const c = new OfflineAudioContext(2, 44100, 44100), b = await c.decodeAudioData(await P.propia.arrayBuffer()).catch(() => { throw new Error('No se pudo leer esa canción. Usa un MP3.'); }); propia = { L: b.getChannelData(0), R: b.getChannelData(b.numberOfChannels > 1 ? 1 : 0) }; }
  return (pista = await enTaller('cancion', { dur: P.dur, musica: P.musica, sonidos: anim.sonidos, propia }));
}
$('#iPlay').onclick = async () => {
  if (corriendo) return parar(); if (!listo || ocupado) return;
  corriendo = true; $('#iPlay').textContent = 'Preparando…';
  try {
    if (!pista) { await audio(); const w = await enTaller('wav', pista, true); if (sonido.src) URL.revokeObjectURL(sonido.src); sonido.src = URL.createObjectURL(new Blob([w], { type: 'audio/wav' })); }
    if (!corriendo) return; $('#iPlay').textContent = 'Pausar';
    if (pos > P.dur - 0.2) pos = 0; sonido.currentTime = pos; await sonido.play().catch(() => {});
    const t0 = performance.now() - pos * 1000;
    while (corriendo && listo) { pos = sonido.paused ? (performance.now() - t0) / 1000 : sonido.currentTime; if (pos >= P.dur - 0.05 || sonido.ended) { pos = P.dur - 0.05; await mostrar(); break; } await mostrar(); await new Promise(requestAnimationFrame); }
  } catch (e) { if (!/reemplazada|montada/.test(e.message)) avisar(e.message); }
  parar();
};
$('#iLinea').oninput = (e) => { parar(); pos = (e.target.value / 1000) * P.dur; mostrar().catch(() => {}); };

// ── Panel de piezas ─────────────────────────────────────────────────────
const archivoDe = (z, i) => (z.poses > 1 ? `${z.id}-${i + 1}.png` : `${z.id}.png`);
const DIFERENCIA = ['', 'misma figura y estilo que la pose 1, con las patas o brazos en la posición contraria', 'misma figura y estilo, a mitad del paso', 'misma figura y estilo, en el aire'];
async function ponerFoto(id, i, blob, extra) { const l = (P.fotos[id] ||= []); l[i] = { blob, fondo: true, circulo: false, voltear: false, ...extra }; await cambioPieza(); }
async function cambioPieza() { guardar(); await pintarPiezas(); await remontar(); }
const elegirImagen = (f) => { const e = $('#fPieza'); e.onchange = () => { const x = e.files[0]; e.value = ''; if (x) f(x); }; e.click(); };

async function pintarPiezas() {
  const guardadas = await almacen.todos('piezas').catch(() => []), urls = (b) => { const u = URL.createObjectURL(b); setTimeout(() => URL.revokeObjectURL(u), 60000); return u; };
  $('#piezas').replaceChildren(...P.piezas.map((z) => {
    const fotos = P.fotos[z.id] || [], n = fotos.filter(Boolean).length, primera = fotos.find(Boolean);
    const d = crear('details', { open: abiertas.has(z.id), ontoggle: () => abiertas[d.open ? 'add' : 'delete'](z.id) },
      crear('summary', {}, crear('img', { className: 'mini', alt: '', src: primera ? urls(primera.blob) : 'data:image/svg+xml,' + encodeURIComponent(z.svg[0].includes('xmlns=') ? z.svg[0] : z.svg[0].replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')) }), crear('span', {}, z.nombre, crear('small', { textContent: n ? 'Con tu imagen' : `Puedes cargar ${archivoDe(z, 0)}` }))),
      z.poses > 1 && crear('p', { className: 'nota', textContent: `Tiene ${z.poses} poses para que se vea en movimiento. Con una sola imagen también funciona.` }),
      crear('div', { className: 'pose' }, crear('span', { textContent: 'Para generarla con IA, copia esta descripción:' }), crear('p', { className: 'prompt', textContent: z.prompt }),
        crear('div', { className: 'dobles' }, boton('Copiar', () => copiar(z.prompt)), crear('a', { className: 'btn claro', textContent: 'Buscar imagen', target: '_blank', rel: 'noopener noreferrer', href: 'https://www.google.com/search?udm=2&tbs=sur:cl&q=' + encodeURIComponent(z.buscar) }))),
      Array.from({ length: z.poses }, (_, i) => {
        const f = fotos[i], marca = (k, t) => { const c = crear('input', { type: 'checkbox', checked: !!f[k], onchange: () => { f[k] = c.checked; cambioPieza(); } }); return crear('label', { className: 'casilla' }, c, t); };
        return crear('div', { className: 'pose' },
          z.poses > 1 && crear('strong', { textContent: `Pose ${i + 1}` }),
          boton(f ? 'Cambiar imagen' : `Subir ${archivoDe(z, i)}`, () => elegirImagen((x) => ponerFoto(z.id, i, x)), 'btn ancho'),
          z.poses > 1 && i > 0 && !f && boton('Copiar descripción de esta pose', () => copiar(`${z.prompt}. ${DIFERENCIA[i]}`), 'enlace'),
          f && marca('fondo', 'Quitar el fondo liso'), f && marca('circulo', 'Recortar en círculo (para caras)'), f && marca('voltear', 'Voltear'),
          f && crear('div', { className: 'dobles' }, boton('Guardar pieza', async () => { try { await almacen.poner('piezas', { nombre: z.nombre, blob: f.blob }); avisar('Guardada para otros videos'); pintarPiezas(); } catch (e) { avisar(e.message); } }), boton('Volver al dibujo', () => { delete fotos[i]; if (!fotos.some(Boolean)) delete P.fotos[z.id]; cambioPieza(); })));
      }),
      guardadas.length > 0 && crear('div', { className: 'pose' }, crear('span', { textContent: 'Tus piezas guardadas' }), crear('div', { className: 'guardadas' }, guardadas.map((q) => crear('button', { type: 'button', ariaLabel: `Usar ${q.nombre}`, onclick: () => ponerFoto(z.id, 0, q.blob) }, crear('img', { className: 'mini', alt: '', src: urls(q.blob) }))))));
    return d;
  }));
}
const copiar = (t) => navigator.clipboard.writeText(t).then(() => avisar('Descripción copiada'), () => avisar('No se pudo copiar: mantén presionado el texto para copiarlo.'));
$('#varias').onclick = () => $('#fVarias').click();
$('#fVarias').onchange = async (e) => {
  const l = [...e.target.files]; e.target.value = ''; let n = 0;
  for (const f of l) { const m = nombreArchivo(f.name.replace(/\.\w+$/, '')).toLowerCase(), z = P.piezas.find((q) => m === q.id.toLowerCase() || m.replace(/-\d$/, '') === q.id.toLowerCase()); if (!z) continue; const i = Math.min(z.poses, +(m.slice(z.id.length).match(/^-(\d)$/)?.[1] || 1)) - 1; (P.fotos[z.id] ||= [])[i] = { blob: f, fondo: true, circulo: false, voltear: false }; n++; }
  avisar(n ? `${n} ${n === 1 ? 'imagen colocada' : 'imágenes colocadas'}` : `Ningún nombre coincide. Usa por ejemplo ${archivoDe(P.piezas[0], 0)}`); if (n) await cambioPieza();
};

// ── Pedir, cambiar y crear ──────────────────────────────────────────────
function pintarTaller() { $('#pedir').hidden = !!P; $('#taller').hidden = !P; if (!P) return; $('#deshacer').hidden = !atras; lista('#cEstilo', [['', 'Dejar el mismo'], ...Object.entries(ESTILOS_IDEA).filter(([k]) => k !== (P.estilo || 'caricatura')).map(([k, e]) => [k, e.nombre])], ''); $('#cParteCaja').hidden = !P.escenas; if (P.escenas) lista('#cParte', [['', 'Todo el video'], ...P.escenas.map((e, i) => [i, `Escena ${i + 1}: ${e.que.slice(0, 60)}`])], ''); pintarAnimo(); notaCancion(); pintarPiezas(); $('#iResultado').replaceChildren(); }
async function usar(p) { P = p; abiertas.clear(); pintarTaller(); guardar(); await montar(Math.min(1.6, p.dur * 0.3)); }
const deEjemplo = (e) => ({ ...structuredClone(e), fotos: {}, propia: null });
for (const [b, e] of [['#verEjemplo', EJEMPLO], ['#verEjemplo2', EJEMPLO2]]) $(b).onclick = () => { atras = null; usar(deEjemplo(e)).then(() => scrollTo(0, 0)).catch((e) => decir($('#ideaNota'), e.message, true)); };

async function conIA(boton, nota, f) {
  if (ocupado) return; if (!hayIA()) { decir(nota, 'Falta la clave de una IA. '); nota.append(crear('a', { href: '#ajustes', textContent: 'Agrégala en Ajustes' }), ' (la de Gemini es gratis).'); return; }
  ocupado = true; parar(); const texto = boton.textContent; const c = new AbortController(); boton.textContent = 'Cancelar'; const previo = boton.onclick; boton.onclick = () => c.abort(); const t0 = Date.now(); let paso = ''; const cuenta = setInterval(() => decir(nota, `${paso} ${reloj((Date.now() - t0) / 1000)}`), 1000);
  try { await f({ senal: c.signal, avisar: (t) => { paso = t; decir(nota, t); } }); decir(nota, ''); } catch (e) { decir(nota, c.signal.aborted ? 'Cancelado.' : e.message, !c.signal.aborted); } finally { clearInterval(cuenta); ocupado = false; boton.textContent = texto; boton.onclick = previo; }
}
$('#crearIdea').onclick = () => { const idea = $('#idea').value.trim(); if (idea.length < 8) return decir($('#ideaNota'), 'Escribe quién sale, qué hace y dónde.', true); conIA($('#crearIdea'), $('#ideaNota'), async (o) => { const r = await crearAnimacion({ idea, formato: nueva.formato, dur: nueva.dur, estilo: nueva.estilo, ...o }); atras = null; await usar({ ...r, idea, formato: nueva.formato, dur: nueva.dur, estilo: nueva.estilo, fotos: {}, propia: null }); scrollTo(0, 0); }); };
$('#aplicarCambio').onclick = () => { const nuevo = $('#cEstilo').value, estilo = nuevo || P.estilo || 'caricatura', parte = !nuevo && P.escenas && $('#cParte').value !== '' ? +$('#cParte').value : null; const cambio = [nuevo && 'Redibuja TODAS las piezas y cambia los colores y fondos al estilo indicado arriba, sin cambiar la historia.', $('#cambio').value.trim()].filter(Boolean).join(' '); if (!cambio) return decir($('#cambioNota'), 'Escribe qué quieres cambiar o elige otro estilo.', true); conIA($('#aplicarCambio'), $('#cambioNota'), async (o) => { const r = await crearAnimacion({ actual: P, cambio, parte, estilo, formato: P.formato, dur: P.dur, ...o }); const antes = P; await usar({ ...P, ...r, estilo }); atras = antes; $('#deshacer').hidden = false; $('#cambio').value = ''; avisar('Cambio aplicado'); }); };
$('#deshacer').onclick = () => { const p = atras; atras = null; usar(p).catch((e) => avisar(e.message)); };
$('#otraIdea').onclick = () => { if (ocupado) return; parar(); anim.cerrar(); listo = false; P = null; atras = null; almacen.borrar('varios', 'idea').catch(() => {}); pintarTaller(); $('#idea').value = ''; decir($('#ideaNota'), ''); scrollTo(0, 0); };

const notaCancion = () => { $('#cancionNota').textContent = P?.propia ? 'Suena tu canción. Si la vas a publicar, asegúrate de tener permiso para usarla.' : 'Las canciones de aquí son originales, sin derechos de autor.'; };
$('#subirCancion').onclick = () => $('#fCancion').click();
$('#fCancion').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 30 * 1048576) return avisar('La canción pesa más de 30 MB.'); P.propia = f; pista = null; try { await audio(); } catch (x) { P.propia = null; avisar(x.message); } pintarAnimo(); notaCancion(); cambioSonido(); };

$('#crearMP4').onclick = async () => {
  if (ocupado || !listo) return; ocupado = true; parar(); let alto = false; cancelar = () => { alto = true; }; const b = $('#crearMP4'); b.disabled = true; $('#iProgreso').hidden = false; $('#iResultado').replaceChildren(); $('#iBarra').value = 0; $('#iPaso').textContent = 'Preparando la música'; $('#brazo').classList.remove('golpe'); void $('#brazo').offsetWidth; $('#brazo').classList.add('golpe');
  try {
    await new Promise((r) => setTimeout(r, 60)); const a = await audio(), [W, H] = TAMANOS[P.formato];
    const blob = await exportar({ animador: anim, W, H, dur: P.dur, audio: a, cancelado: () => alto, avance: (x) => { $('#iBarra').value = x; $('#iPaso').textContent = `Creando el video: ${Math.round(x * 100)} %`; } });
    $('#iResultado').replaceChildren(fichaVideo(blob, P.titulo));
    await almacen.poner('videos', { id: Date.now(), nombre: P.titulo, dur: P.dur, blob, proyecto: P }).then(() => avisar('Guardado en «Mis videos»'), (e) => avisar(e.message));
    $('#iResultado').scrollIntoView({ block: 'center' });
  } catch (e) { if (!alto) $('#iResultado').replaceChildren(crear('p', { className: 'mal', textContent: e.message })); }
  finally { ocupado = false; b.disabled = false; $('#iProgreso').hidden = true; mostrar().catch(() => {}); }
};
$('#iCancelar').onclick = () => cancelar?.();

const TABS = { piezas: 'Piezas', cambios: 'Cambios', musica: 'Música' };
const pintarTabs = () => { [...$('#pestanas').children].forEach((b, i) => { const si = Object.keys(TABS)[i] === tab; b.setAttribute('aria-selected', si); }); $$('[data-panel]').forEach((s) => (s.hidden = s.dataset.panel !== tab)); };
$('#pestanas').append(...Object.entries(TABS).map(([k, t]) => { const b = boton(t, () => { tab = k; pintarTabs(); }, ''); b.setAttribute('role', 'tab'); return b; })); pintarTabs();

export async function reabrirIdea(p) { atras = null; await usar(p); }
let iniciado = false;
export async function entrar() { if (iniciado) { if (P && !listo) remontar(); return; } iniciado = true; if (!P) { const p = await almacen.leer('varios', 'idea').catch(() => null); if (p && !P) await usar(p).catch(() => { P = null; pintarTaller(); }); } }
export const salir = parar;
