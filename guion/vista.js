// Pantalla «Video desde un guion».
import { $, $$, crear, boton, opciones, almacen, avisar, fichaVideo, reloj, enTaller } from '../util.js';
import { hayIA } from '../ia.js';
import { NOMBRES_ANIMO } from '../video/musica.js';
import { TAMANOS } from '../idea/animador.js';
import { exportar } from '../idea/exportar.js';
import { limpiar, separar, estimar, MAX_SEGUNDOS } from './texto.js';
import { planear, dibujar, ficha } from './director.js';
import { buscar, descargar, hayBancos, deBanco } from './bancos.js';
import { leerAudio, sincronizar } from './oido.js';
import { Pintor } from './pintor.js';
import { ejemplo } from './ejemplo.js';
import { abrirGrabadora } from './grabadora.js';

const nuevo = { formato: 'horizontal', voz: null };
let P = null, ocupado = false, tab = 'escenas', corriendo = false, listo = false, pos = 0, pista = null, version = 0, cancelar = null;
const pintor = new Pintor(), cine = $('#gCine'), g = cine.getContext('2d'), sonido = new Audio(), abiertas = new Set();
const decir = (el, t, mal) => { el.className = mal ? 'mal' : 'nota'; el.textContent = t; }, sello = () => Date.now() + Math.random();
const urls = (b) => { const u = URL.createObjectURL(b); setTimeout(() => URL.revokeObjectURL(u), 60000); return u; };
let tGuardar; const guardar = () => { clearTimeout(tGuardar); tGuardar = setTimeout(() => P && almacen.poner('varios', P, 'guion').catch((e) => avisar(e.message)), 700); };
const elegir = (id, f) => { const e = $(id); e.onchange = () => { const l = [...e.files]; e.value = ''; if (l.length) f(e.multiple ? l : l[0]); }; e.click(); };

// ── Pedir ───────────────────────────────────────────────────────────────
opciones($('#gFormato'), [['horizontal', 'Horizontal (YouTube)'], ['vertical', 'Vertical (Shorts)']], () => nuevo.formato, (v) => { nuevo.formato = v; });
const pintarVoz = () => { $('#gVozNota').textContent = nuevo.voz ? `Lista: ${nuevo.voz.name || 'tu narración'}` : 'Grábala aquí leyendo el guion en pantalla, o sube un audio tuyo o hecho con IA. También puedes ponerla después.'; $('#gVoz').textContent = nuevo.voz ? 'Subir otra narración' : 'Subir narración'; $('#gGrabar').textContent = nuevo.voz ? 'Grabar otra vez' : 'Grabar mi voz'; const o = $('#gOir'); if (o.src) URL.revokeObjectURL(o.src); o.hidden = !nuevo.voz; nuevo.voz ? (o.src = URL.createObjectURL(nuevo.voz)) : o.removeAttribute('src'); };
$('#gVoz').onclick = () => elegir('#fVoz', (f) => { nuevo.voz = f; pintarVoz(); });
$('#gGrabar').onclick = () => { const s = separar(limpiar($('#gTexto').value)); if (s.palabras.length < 12) { $('#gTexto').focus(); return avisar('Primero pega el guion que vas a leer.'); } $('#gOir').pause(); abrirGrabadora(s, (f) => { nuevo.voz = f; pintarVoz(); avisar('Grabación lista'); }); };
$('#gTexto').oninput = () => { const n = separar(limpiar($('#gTexto').value)), s = n.palabras.length ? estimar(n.palabras) : 0; $('#gLargo').textContent = s ? `${n.palabras.length} palabras, unos ${reloj(s)}${s > MAX_SEGUNDOS ? '. Es demasiado largo: el máximo es de unos 3 minutos' : ''}` : 'Hasta unos 3 minutos. Lo que esté entre corchetes no se narra.'; };

async function conCancelar(b, nota, f) {
  if (ocupado) return; ocupado = true; parar(); const c = new AbortController(), texto = b.textContent, previo = b.onclick, t0 = Date.now(); let paso = ''; b.textContent = 'Cancelar'; b.onclick = () => c.abort(); const cuenta = setInterval(() => decir(nota, `${paso} ${reloj((Date.now() - t0) / 1000)}`), 1000);
  try { await f({ senal: c.signal, avisar: (t) => { paso = t; decir(nota, t); } }); decir(nota, ''); return true; } catch (e) { decir(nota, c.signal.aborted ? 'Cancelado.' : e.message, !c.signal.aborted); } finally { clearInterval(cuenta); ocupado = false; b.textContent = texto; b.onclick = previo; }
}
const faltaClave = (nota, t, que) => { decir(nota, t + ' ', true); nota.append(crear('a', { href: '#ajustes', textContent: que })); };

$('#gCrear').onclick = () => {
  const nota = $('#gNota'), guion = limpiar($('#gTexto').value), s = separar(guion); if (s.palabras.length < 12) return decir(nota, 'Pega el guion completo del video.', true);
  if (!nuevo.voz && estimar(s.palabras) > MAX_SEGUNDOS) return decir(nota, 'El guion es demasiado largo. Por ahora el máximo es de unos 3 minutos.', true);
  if (!hayIA()) return faltaClave(nota, 'Falta la clave de una IA para leer el guion.', 'Agrégala en Ajustes (la de Gemini es gratis)');
  const conClips = $('#gClips').checked, formato = nuevo.formato;
  conCancelar($('#gCrear'), nota, async (o) => {
    const p = { tipo: 'guion', guion: $('#gTexto').value, formato, ...s, voz: null, propia: null, subtitulos: true, volumen: 'media' };
    await conVoz(p, nuevo.voz, o); Object.assign(p, await planear({ ...s, vertical: formato === 'vertical', ...o })); p.musica = { animo: p.animo };
    const aviso = await completar(p, { conClips, ...o }); await usar(p); scrollTo(0, 0); if (aviso) avisar(aviso);
  });
};
$('#gEjemplo').onclick = () => conCancelar($('#gEjemplo'), $('#gNota'), async (o) => {
  o.avisar('Armando el ejemplo…'); const e = await ejemplo(), p = { tipo: 'guion', guion: e.frases.map((f) => f.texto).join('\n'), formato: 'horizontal', propia: null, subtitulos: true, volumen: 'media', ...e, musica: { animo: e.animo }, ejemplo: true };
  await conVoz(p, e.voz, o, true); await usar(p); scrollTo(0, 0);
});

/** Mide la narración y pone el segundo de cada palabra. Sin narración, usa tiempos aproximados. */
async function conVoz(p, voz, o, rapido) {
  if (!voz) { p.voz = null; p.sinc = null; p.dur = estimar(p.palabras); return; }
  const a = await leerAudio(voz); if (a.dur > MAX_SEGUNDOS) throw new Error('La narración dura demasiado. Por ahora el máximo es de unos 3 minutos.'); if (a.dur < 2) throw new Error('La narración es demasiado corta.');
  const palabras = structuredClone(p.palabras), sinc = rapido ? ((await import('./texto.js')).porPausas(palabras, a.x, 44100), { modo: 'pausas', acierto: null }) : await sincronizar(palabras, a, o);
  Object.assign(p, { palabras, sinc, voz, dur: +(a.dur + 0.7).toFixed(2) });
}

// ── Imágenes automáticas ────────────────────────────────────────────────
const ponerDeBanco = async (m, x, clip) => { const blob = await descargar(x), c = { autor: x.autor, enlace: x.enlace, banco: deBanco(x.id) }; if (clip) { m.video = { blob, n: sello() }; delete m.foto; m.mini = x.mini; } else { m.foto = { blob, fondo: false, circulo: false, voltear: false, n: sello() }; delete m.video; delete m.mini; if (!m.esFondo && m.modo === 'recorte' && !x.transparente) m.modo = 'tarjeta'; } m.credito = c; };
async function completar(p, { conClips, senal, avisar }) {
  const todos = Object.values(p.medios), vertical = p.formato === 'vertical'; let aviso = '', hechos = 0;
  if (hayBancos()) {
    const usados = new Set(), cola = todos.filter((m) => !m.propio); let error = null, i = 0;
    const uno = async (m) => {
      const intentos = m.esFondo ? [conClips && m.clip && { clip: true, vertical }, { vertical }] : [m.modo === 'recorte' && { transparente: true }, { vertical: m.modo === 'pantalla' && vertical }];
      for (const q of intentos.filter(Boolean)) try { const l = (await buscar({ q: m.buscar, ...q })).filter((x) => !usados.has(x.id)); if (!l.length) continue; const x = l[0]; usados.add(x.id); await ponerDeBanco(m, x, q.clip); return; } catch (e) { error = e; }
    };
    avisar('Buscando fotos y clips…');
    await Promise.all(Array.from({ length: 4 }, async () => { while (i < cola.length && !senal.aborted) { await uno(cola[i++]); avisar(`Buscando fotos y clips: ${++hechos} de ${cola.length}…`); } })); if (senal.aborted) throw new Error('Cancelado.');
    if (error && !todos.some((m) => m.foto || m.video)) aviso = error.message;
  }
  const faltan = todos.filter((m) => !m.foto && !m.video && !m.svg);
  if (faltan.length) try { await dibujar(faltan, { formato: p.formato, senal, avisar }); } catch (e) { if (senal.aborted) throw e; aviso ||= 'Algunas imágenes quedaron sin dibujo. Ponles una foto en «Escenas».'; }
  return aviso;
}

// ── Vista previa ────────────────────────────────────────────────────────
async function usar(p) { P = p; pista = null; listo = false; abiertas.clear(); abiertas.add('e0'); tab = 'escenas'; pintarTaller(); guardar(); await montar(Math.min(1.2, p.dur / 3)); }
async function montar(en) { const v = ++version; parar(); listo = false; const [W, H] = TAMANOS[P.formato]; if (cine.width !== W || cine.height !== H) { cine.width = W; cine.height = H; } if (!(await pintor.montar(P)) || v !== version) return; listo = true; pos = Math.min(en ?? pos, P.dur - 0.05); await mostrar(); }
const remontar = (en) => montar(en).catch((e) => avisar(e.message));
async function mostrar() { if (!listo) return; const b = await pintor.cuadro(Math.min(pos, P.dur - 0.001)); g.drawImage(b, 0, 0); b.close(); $('#gLinea').value = (pos / P.dur) * 1000; $('#gReloj').textContent = reloj(pos); }
function parar() { corriendo = false; sonido.pause(); $('#gPlay').textContent = 'Reproducir'; }
/** Un cambio en el proyecto: se guarda, se vuelve a pintar la lista y se muestra ese momento. */
const cambio = (en) => { pista = null; guardar(); pintarEscenas(); return remontar(en); };
async function audio() {
  if (pista) return pista; let voz = null, propia = null; if (P.voz) voz = (await leerAudio(P.voz)).x;
  if (P.propia) { const { b } = await leerAudio(P.propia); propia = { L: b.getChannelData(0), R: b.getChannelData(b.numberOfChannels > 1 ? 1 : 0) }; }
  return (pista = await enTaller('narrado', { dur: P.dur, musica: P.musica, volumen: P.volumen, sonidos: P.efectos === false ? [] : pintor.sonidos(), propia, voz }));
}
$('#gPlay').onclick = async () => {
  if (corriendo) return parar(); if (!listo || ocupado) return; corriendo = true; $('#gPlay').textContent = 'Preparando…';
  try {
    if (!pista || !sonido.src) { await audio(); const w = await enTaller('wav', pista, true); if (sonido.src) URL.revokeObjectURL(sonido.src); sonido.src = URL.createObjectURL(new Blob([w], { type: 'audio/wav' })); }
    if (!corriendo) return; $('#gPlay').textContent = 'Pausar'; if (pos > P.dur - 0.2) pos = 0; sonido.currentTime = pos; await sonido.play().catch(() => {}); const t0 = performance.now() - pos * 1000;
    while (corriendo && listo) { pos = sonido.paused ? (performance.now() - t0) / 1000 : sonido.currentTime; if (pos >= P.dur - 0.05 || sonido.ended) { pos = P.dur - 0.05; await mostrar(); break; } await mostrar(); await new Promise(requestAnimationFrame); }
  } catch (e) { avisar(e.message); } parar();
};
let yendo = false; const irA = async (t) => { parar(); pos = t; if (yendo) return; yendo = true; try { let q; do { q = pos; await mostrar(); } while (q !== pos); } catch { /* se reemplazó */ } yendo = false; };
$('#gLinea').oninput = (e) => irA((e.target.value / 1000) * P.dur);

// ── Escenas ─────────────────────────────────────────────────────────────
const NOMBRE_MODO = { recorte: 'Recortado, sin fondo', tarjeta: 'Foto con marco', pantalla: 'Pantalla completa' };
const segundo = (x) => Math.max(0, P.palabras[x.i].t0 + (x.ajuste || 0));
const copiar = (t) => navigator.clipboard.writeText(t).then(() => avisar('Descripción copiada'), () => avisar('No se pudo copiar: mantén presionado el texto para copiarlo.'));
const limpia = (w) => w.replace(/^[^\p{L}\d]+|[^\p{L}\d%]+$/gu, '');
async function ponerArchivo(m, f, en) {
  if (/^video\//.test(f.type)) { if (!m.esFondo && m.modo !== 'pantalla') m.modo = 'pantalla'; if (f.size > 80 * 1048576) return avisar('Ese clip pesa más de 80 MB. Usa uno más corto.'); m.video = { blob: f, n: sello() }; delete m.foto; delete m.mini; } else { m.foto = { blob: f, fondo: !m.esFondo && m.modo === 'recorte', circulo: false, voltear: false, n: sello() }; delete m.video; delete m.mini; }
  delete m.credito; await cambio(en);
}
function estadoDe(m) { return m.video || m.foto ? (m.credito ? `${m.video ? 'Clip' : 'Foto'} de ${m.credito.banco}` : m.video ? 'Con tu clip' : 'Con tu imagen') : m.svg ? 'Es un dibujo' : 'Falta la imagen'; }
function filaMedio(m, { en, x, e }) {
  const clave = x ? `${e.desde}-${x.medio}-${x.i}` : m.id, archivo = `${m.id}.${m.esFondo ? 'jpg' : 'png'}`, real = m.video || m.foto, mini = m.foto ? urls(m.foto.blob) : m.mini || (m.svg ? 'data:image/svg+xml,' + encodeURIComponent(m.svg.includes('xmlns=') ? m.svg : m.svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')) : '');
  const marca = (k, t) => crear('label', { className: 'casilla' }, crear('input', { type: 'checkbox', checked: !!m.foto[k], onchange: (ev) => { m.foto[k] = ev.target.checked; cambio(en); } }), t);
  const mover = (d) => { x.ajuste = Math.max(-3, Math.min(3, +((x.ajuste || 0) + d).toFixed(1))); cambio(segundo(x) + 0.4); };
  const d = crear('details', { open: abiertas.has(clave), ontoggle: () => { if (d.open === abiertas.has(clave)) return; abiertas[d.open ? 'add' : 'delete'](clave); if (d.open) irA(en); } },
    crear('summary', {}, mini ? crear('img', { className: 'mini', alt: '', src: mini, referrerPolicy: 'no-referrer' }) : crear('span', { className: 'mini' }), crear('span', {}, m.esFondo ? `Fondo: ${m.nombre}` : m.nombre, crear('small', { textContent: `${x ? `Al decir «${limpia(P.palabras[x.i].w)}», ${reloj(segundo(x))}. ` : ''}${estadoDe(m)}` }))),
    crear('div', { className: 'pose' },
      m.propio && !real && crear('p', { className: 'bien', textContent: 'Es algo muy específico: los bancos gratis no suelen tenerlo. Conviene que subas tu foto.' }),
      !real && crear('p', { className: 'nota', textContent: `Puedes cambiar este dibujo por una imagen real llamada ${archivo}.` }),
      boton('Buscar en Pexels y Pixabay', () => abrirGaleria(m, en), 'btn ancho'), boton(m.esFondo ? 'Subir foto o clip' : `Subir ${archivo}`, () => elegir('#fMedio', (f) => ponerArchivo(m, f, en)), 'btn claro ancho'),
      m.credito && crear('a', { href: /^https:\/\//.test(m.credito.enlace) ? m.credito.enlace : '#guion', target: '_blank', rel: 'noopener noreferrer', textContent: `De ${m.credito.autor || 'autor sin nombre'}, en ${m.credito.banco}` }),
      m.foto && !m.esFondo && m.modo === 'recorte' && marca('fondo', 'Quitar el fondo liso'), m.foto && !m.esFondo && m.modo !== 'pantalla' && marca('circulo', 'Recortar en círculo (para caras)'), m.foto && marca('voltear', 'Voltear'),
      !m.esFondo && crear('label', {}, 'Cómo se ve', crear('select', { onchange: (ev) => { m.modo = ev.target.value; if (m.foto && !m.credito) m.foto.fondo = m.modo === 'recorte'; cambio(en); } }, Object.entries(NOMBRE_MODO).map(([k, t]) => crear('option', { value: k, textContent: t, selected: k === m.modo })))),
      x && crear('div', { className: 'campo' }, crear('span', { textContent: 'Momento en que aparece' }), crear('div', { className: 'dobles' }, boton('Antes', () => mover(-0.2)), boton('Después', () => mover(0.2)))),
      crear('details', {}, crear('summary', { textContent: 'Generarla con IA' }), crear('p', { className: 'prompt', textContent: m.prompt }), boton('Copiar descripción', () => copiar(m.prompt), 'btn claro ancho')),
      real && m.svg && boton('Volver al dibujo', () => { delete m.foto; delete m.video; delete m.credito; delete m.mini; cambio(en); }, 'enlace'),
      x && boton('Quitar de la escena', () => { e.elementos.splice(e.elementos.indexOf(x), 1); cambio(en); }, 'enlace')));
  return d;
}
function pintarEscenas() {
  if (!P) return; $('#gEscenas').replaceChildren(...P.escenas.map((e, n) => {
    const t0 = n ? P.palabras[e.desde].t0 : 0, k = `e${n}`, marcadas = new Set(e.elementos.map((x) => x.i)), ops = []; for (let i = e.desde; i <= e.hasta; i++) if (P.palabras[i].n.length > 2 && !marcadas.has(i)) ops.push(crear('option', { value: i, textContent: limpia(P.palabras[i].w) }));
    const que = crear('select', { ariaLabel: 'Palabra' }, crear('option', { value: '', textContent: 'Agregar algo al decir…' }), ops);
    que.onchange = () => { const i = +que.value, w = limpia(P.palabras[i].w); let id = ficha(w); if (P.medios[id]?.esFondo) id += '-2'; P.medios[id] ||= { id, nombre: w[0].toUpperCase() + w.slice(1), esFondo: false, buscar: w, espanol: true, prompt: `${w}, fotografía realista, fondo transparente, sin texto`, propio: false, modo: 'recorte' }; e.elementos.push({ medio: id, i, ajuste: 0 }); abiertas.add(`${e.desde}-${id}-${i}`); const en = P.palabras[i].t0 + 0.4; cambio(en); const m = P.medios[id]; if (!m.foto && !m.video && !m.svg) { abrirGaleria(m, en); if (hayBancos()) G.vacio = () => { e.elementos = e.elementos.filter((x) => x.medio !== id || x.i !== i); cambio(en); }; } };
    const frase = crear('p', { className: 'frase' }); for (let i = e.desde; i <= e.hasta; i++) frase.append(marcadas.has(i) ? crear('mark', { textContent: P.palabras[i].w }) : P.palabras[i].w, ' ');
    const d = crear('details', { open: abiertas.has(k), ontoggle: () => { if (d.open === abiertas.has(k)) return; abiertas[d.open ? 'add' : 'delete'](k); if (d.open) irA(t0 + 0.7); } }, crear('summary', {}, crear('span', {}, `Escena ${n + 1}, ${reloj(t0)}`, crear('small', { textContent: [P.medios[e.fondo].nombre, ...e.elementos.map((x) => P.medios[x.medio].nombre)].join(', ') }))),
      frase, crear('div', { className: 'medios' }, filaMedio(P.medios[e.fondo], { en: t0 + 0.7, e }), [...e.elementos].sort((a, b) => a.i - b.i).map((x) => filaMedio(P.medios[x.medio], { en: segundo(x) + 0.5, x, e }))), que);
    return d;
  }));
}
$('#gVarias').onclick = () => elegir('#fMedios', async (l) => { let n = 0; for (const f of l) { const m = P.medios[ficha(f.name.replace(/\.\w+$/, ''))]; if (!m) continue; m.foto = { blob: f, fondo: !m.esFondo && m.modo === 'recorte', circulo: false, voltear: false, n: sello() }; delete m.video; delete m.credito; delete m.mini; n++; } avisar(n ? `${n} ${n === 1 ? 'imagen colocada' : 'imágenes colocadas'}` : `Ningún nombre coincide. Usa por ejemplo ${Object.values(P.medios).find((m) => !m.esFondo)?.id || 'fondo-1'}.png`); if (n) cambio(); });

// ── Buscador de fotos y clips ───────────────────────────────────────────
const galeria = $('#galeria'); let G = null;
function abrirGaleria(m, en) {
  parar(); G = { m, en, clip: !!m.video, pagina: 1, n: 0 }; $('#gaTitulo').textContent = m.nombre; $('#gaBuscar').value = m.buscar; G.original = m.espanol ? null : m.buscar; $('#gaTipo').hidden = !m.esFondo && m.modo !== 'pantalla'; if ($('#gaTipo').hidden) G.clip = false;
  opciones($('#gaTipo'), [[false, 'Fotos'], [true, 'Clips de video']], () => G.clip, (v) => { G.clip = v; buscarEnGaleria(); }); galeria.showModal();
  if (!hayBancos()) { $('#gaFotos').replaceChildren(); $('#gaMas').hidden = true; return faltaClave($('#gaNota'), 'Para buscar aquí falta la clave gratis de Pexels o Pixabay.', 'Agrégala en Ajustes'); } buscarEnGaleria();
}
async function buscarEnGaleria(mas) {
  const q = $('#gaBuscar').value.trim(), v = ++G.n, { m, clip } = G; if (!q) return; if (!mas) { G.pagina = 1; $('#gaFotos').replaceChildren(); } decir($('#gaNota'), 'Buscando…'); $('#gaMas').hidden = true;
  try {
    const base = { q, clip, vertical: P.formato === 'vertical' && (m.esFondo || m.modo === 'pantalla'), espanol: q !== G.original, pagina: G.pagina }, rs = await Promise.allSettled([!clip && !m.esFondo && m.modo === 'recorte' ? buscar({ ...base, transparente: true }) : [], buscar(base)]); if (v !== G.n) return;
    if (rs[1].status === 'rejected' && !rs[0].value?.length) throw rs[1].reason; const vistos = new Set(), l = rs.flatMap((r) => r.value || []).filter((x) => !vistos.has(x.id) && vistos.add(x.id));
    decir($('#gaNota'), l.length || mas ? '' : 'No apareció nada. Prueba con otra palabra.'); $('#gaMas').hidden = l.length < 10;
    $('#gaFotos').append(...l.map((x) => crear('button', { type: 'button', ariaLabel: `Usar ${clip ? 'clip' : 'foto'} de ${x.autor || 'autor sin nombre'}, ${deBanco(x.id)}`, onclick: async (ev) => { const b = ev.currentTarget; if (galeria.dataset.bajando) return; galeria.dataset.bajando = 1; b.classList.add('bajando'); decir($('#gaNota'), 'Descargando…'); const { en } = G; try { await ponerDeBanco(m, x, clip); galeria.close(); cambio(en); } catch (e) { decir($('#gaNota'), e.message, true); } b.classList.remove('bajando'); delete galeria.dataset.bajando; } }, crear('img', { alt: '', loading: 'lazy', src: x.mini, referrerPolicy: 'no-referrer' }), crear('small', { textContent: `${deBanco(x.id)}${x.seg ? `, ${reloj(x.seg)}` : ''}` }))));
  } catch (e) { if (v === G.n) decir($('#gaNota'), e.message, true); }
}
$('#gaForma').onsubmit = (e) => { e.preventDefault(); $('#gaBuscar').blur(); if (hayBancos()) buscarEnGaleria(); }; $('#gaMas').onclick = () => { G.pagina++; buscarEnGaleria(true); }; $('#gaCerrar').onclick = () => galeria.close(); galeria.addEventListener('close', () => { if (!G) return; G.n++; const { m, vacio } = G; G.vacio = null; if (vacio && !m.foto && !m.video) vacio(); }); galeria.addEventListener('click', (e) => { if (e.target === galeria || e.target.closest('a[href="#ajustes"]')) galeria.close(); });

// ── Audio y texto ───────────────────────────────────────────────────────
const pintarAnimo = opciones($('#gAnimo'), Object.entries(NOMBRES_ANIMO), () => (P?.propia ? '' : P?.musica.animo), (v) => { P.propia = null; P.musica = { animo: v }; soloAudio(); });
const pintarVolumen = opciones($('#gVolumen'), [['baja', 'Baja'], ['media', 'Media'], ['alta', 'Alta']], () => P?.volumen, (v) => { P.volumen = v; soloAudio(); });
function soloAudio() { parar(); pista = null; guardar(); $('#gCancionNota').textContent = P.propia ? 'Suena tu canción. Si vas a publicar el video, asegúrate de tener permiso para usarla.' : 'Las canciones de aquí son originales, sin derechos de autor.'; }
const estadoVoz = () => { const s = P.sinc; $('#gVozEstado').textContent = !P.voz ? 'Sin narración: los tiempos son aproximados. Al subirla, todo se acomoda a tu voz.' : P.ejemplo ? 'Voz de prueba hecha por computadora.' : s?.modo === 'exacto' ? `Sincronizada palabra por palabra (reconoció el ${Math.round(s.acierto * 100)} % del guion).` : s?.acierto != null ? `El audio no se parece mucho al guion. Revisa que sea el correcto: los tiempos quedaron aproximados.${s.oido ? ` Se oyó: «${s.oido}»` : ''}` : 'Sincronizada solo por las pausas de tu voz, porque no se pudo reconocer palabra por palabra. Revisa tu internet y toca «Sincronizar otra vez».'; $('#gSinc').hidden = !P.voz; $('#gOtraVoz').textContent = P.voz ? 'Subir otra narración' : 'Subir narración'; $('#gGrabarOtra').textContent = P.voz ? 'Grabar otra vez' : 'Grabar mi voz'; };
const resinc = (b, voz) => conCancelar(b, $('#gSincNota'), async (o) => { await conVoz(P, voz, o); P.ejemplo = false; pista = null; }).then((si) => { if (!si) return; estadoVoz(); cambio(); });
$('#gOtraVoz').onclick = () => elegir('#fVoz', (f) => { P.ejemplo = false; resinc($('#gOtraVoz'), f); }); $('#gGrabarOtra').onclick = () => { if (ocupado) return; parar(); abrirGrabadora(P, (f) => { P.ejemplo = false; resinc($('#gGrabarOtra'), f); }); }; $('#gSinc').onclick = () => resinc($('#gSinc'), P.voz);
$('#gCancion').onclick = () => elegir('#fCancionG', async (f) => { if (f.size > 30 * 1048576) return avisar('La canción pesa más de 30 MB.'); try { await leerAudio(f); P.propia = f; } catch (e) { return avisar(e.message); } pintarAnimo(); soloAudio(); });
$('#gSubs').onchange = (e) => { P.subtitulos = e.target.checked; guardar(); mostrar(); }; $('#gEfectos').onchange = (e) => { P.efectos = e.target.checked; soloAudio(); };

// ── Taller y video final ────────────────────────────────────────────────
function pintarTaller() { $('#gPedir').hidden = !!P; $('#gTaller').hidden = !P; if (!P) return; $('#gNombre').value = P.titulo; $('#gSubs').checked = P.subtitulos !== false; $('#gEfectos').checked = P.efectos !== false; pintarAnimo(); pintarVolumen(); soloAudio(); estadoVoz(); pintarEscenas(); pintarTabs(); $('#gResultado').replaceChildren(); }
$('#gNombre').oninput = (e) => { P.titulo = e.target.value.trim() || 'Mi video'; guardar(); };
$('#gMP4').onclick = async () => {
  if (ocupado || !listo) return; ocupado = true; parar(); let alto = false; cancelar = () => { alto = true; }; const b = $('#gMP4'); b.disabled = true; $('#gProgreso').hidden = false; $('#gResultado').replaceChildren(); $('#gBarra').value = 0; $('#gPaso').textContent = 'Preparando el audio'; const t0 = Date.now();
  $$('#gTaller section, #gTaller .pestanas').forEach((s) => (s.inert = true));
  try {
    const a = await audio(), [W, H] = TAMANOS[P.formato];
    const blob = await exportar({ animador: pintor, W, H, dur: P.dur, audio: a, cancelado: () => alto, avance: (x) => { $('#gBarra').value = x; const queda = x > 0.04 ? ((Date.now() - t0) / x) * (1 - x) / 60000 : 0; $('#gPaso').textContent = `Creando el video: ${Math.round(x * 100)} %${queda ? queda < 1 ? ', falta menos de un minuto' : `, faltan unos ${Math.ceil(queda)} min` : ''}`; } });
    $('#gResultado').replaceChildren(fichaVideo(blob, P.titulo)); await almacen.poner('videos', { id: Date.now(), nombre: P.titulo, dur: Math.round(P.dur), blob, proyecto: P }).then(() => avisar('Guardado en «Mis videos»'), (e) => avisar(e.message)); $('#gResultado').scrollIntoView({ block: 'center' });
  } catch (e) { if (!alto) $('#gResultado').replaceChildren(crear('p', { className: 'mal', textContent: e.message })); }
  finally { ocupado = false; b.disabled = false; $('#gProgreso').hidden = true; $$('#gTaller section, #gTaller .pestanas').forEach((s) => (s.inert = false)); mostrar().catch(() => {}); }
};
$('#gCancelar').onclick = () => cancelar?.();
$('#gOtro').onclick = (e) => { if (ocupado) return; const b = e.currentTarget; if (!b.dataset.si) { b.dataset.si = 1; b.textContent = 'Sí, empezar otro y descartar este'; setTimeout(() => { delete b.dataset.si; b.textContent = 'Empezar otro guion'; }, 5000); return; } delete b.dataset.si; b.textContent = 'Empezar otro guion'; parar(); clearTimeout(tGuardar); listo = false; version++; P = null; pista = null; nuevo.voz = null; pintarVoz(); pintor.soltar(); almacen.borrar('varios', 'guion').catch(() => {}); pintarTaller(); $('#gTexto').value = ''; $('#gTexto').oninput(); decir($('#gNota'), ''); scrollTo(0, 0); };

const TABS = { escenas: 'Escenas', audio: 'Audio y texto' }, tabs = $('#gPestanas'), pintarTabs = () => { [...tabs.children].forEach((b, i) => b.setAttribute('aria-selected', Object.keys(TABS)[i] === tab)); $$('[data-gpanel]').forEach((s) => (s.hidden = s.dataset.gpanel !== tab)); };
tabs.append(...Object.entries(TABS).map(([k, t]) => { const b = boton(t, () => { tab = k; pintarTabs(); }, ''); b.setAttribute('role', 'tab'); return b; })); pintarTabs(); pintarVoz(); $('#gTexto').oninput();

export async function reabrirGuion(p) { await usar(p); }
let iniciado = false;
export async function entrar() { $('#gBancos').hidden = hayBancos(); if (iniciado) return; iniciado = true; if (!P) { const p = await almacen.leer('varios', 'guion').catch(() => null); if (p && !P) await usar(p).catch(() => { P = null; pintarTaller(); }); } }
export const salir = parar;
