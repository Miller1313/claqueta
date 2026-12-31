// Pantalla «Promocionar un sistema».
import { unzip, zip } from './lib/fflate.js';
import { medidas, MAX_ESCENAS, ESTILOS, planificar } from './video/plan.js';
import { resumirCodigo, colorPrincipal, guionSimple, guionIA } from './analizar.js';
import { $, $$, crear, memoria, boton, opciones, fichaVideo, reloj, enTaller } from './util.js';
import { servidor, puedeGrabar } from './servidor.js';
import { hayIA } from './ia.js';

const LIMITE = 25 * 1024 * 1024;

const VACIO = { origen: 'archivos', inicio: '', enlace: '', nombre: '', descripcion: '', pantalla: 'telefono', previas: [], preparacion: '', gancho: '', lema: '', escenas: [], beneficios: [], cierre: { titulo: '', boton: '', contacto: '', precio: '' }, estilo: 'tecnologico', color: '#3355ff', logo: '', formato: 'vertical', duracion: 30, musica: 'pulso' };
let P = { ...structuredClone(VACIO), ...(memoria.leer('borrador') || {}) };
let archivos = null;       // código cargado { ruta: bytes }
let capturas = [];         // [{ nombre, datos, url }]
let reutilizar = null;     // archivos de un video anterior { ruta: {sha} }
let paso = 1, vigilando = null, trabajando = false;

let tGuardar; const guardar = () => { clearTimeout(tGuardar); tGuardar = setTimeout(() => { memoria.guardar('borrador', P); montarPrevia(); }, 350); };

// ── Campos simples ──────────────────────────────────────────────────────
const CAMPOS = { nombre: 'nombre', descripcion: 'descripcion', pantalla: 'pantalla', enlace: 'enlace', inicio: 'inicio', preparacion: 'preparacion', gancho: 'gancho', lema: 'lema', color: 'color', cierreTitulo: 'cierre.titulo', cierreBoton: 'cierre.boton', cierrePrecio: 'cierre.precio', cierreContacto: 'cierre.contacto' };
for (const [id, r] of Object.entries(CAMPOS)) $('#' + id).addEventListener('input', (e) => { const [a, b] = r.split('.'); if (b) P[a][b] = e.target.value; else P[a] = e.target.value; if (id === 'color') $('#colorTexto').textContent = P.color; guardar(); });
$('#beneficios').addEventListener('input', (e) => { P.beneficios = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 4); guardar(); });

const OPCIONES = {
  origen: [['archivos', 'Código'], ['enlace', 'Enlace'], ['capturas', 'Capturas']],
  estilo: Object.entries(ESTILOS).map(([k, e]) => [k, e.nombre]),
  formato: [['vertical', 'Vertical'], ['horizontal', 'Horizontal']],
  duracion: [[15, '15 s'], [30, '30 s'], [45, '45 s'], [60, '1 min'], [90, '1:30'], [120, '2 min']],
  musica: [['pulso', 'Pulso moderno'], ['fiesta', 'Ritmo alegre'], ['calma', 'Calma'], ['ninguna', 'Sin música']],
};
const repintar = Object.entries(OPCIONES).map(([k, ops]) => opciones($('#' + k), ops, () => P[k], (v) => { P[k] = v; pintarOpciones(); pintarEscenas(); guardar(); }));
function pintarOpciones() {
  repintar.forEach((f) => f());
  $$('[data-si]').forEach((e) => (e.hidden = e.dataset.si !== P.origen)); $$('[data-no]').forEach((e) => (e.hidden = e.dataset.no === P.origen));
}

// ── Acciones y escenas ──────────────────────────────────────────────────
const TIPOS = { tocar: 'Tocar', escribir: 'Escribir', bajar: 'Bajar', esperar: 'Esperar', abrir: 'Abrir' };
function editorAcciones(lista, repintar) {
  const caja = crear('div', { className: 'acciones' });
  lista.forEach((a, i) => {
    const sel = crear('select', { ariaLabel: 'Acción' }, ...Object.entries(TIPOS).map(([v, t]) => crear('option', { value: v, textContent: t, selected: v === a.tipo })));
    sel.onchange = () => { a.tipo = sel.value; repintar(); guardar(); };
    const campo = (k, ph) => crear('input', { value: a[k] || '', placeholder: ph, ariaLabel: ph, autocapitalize: 'off', oninput: (e) => { a[k] = e.target.value; guardar(); } });
    const campos = [];
    if (a.tipo === 'tocar' || a.tipo === 'escribir') campos.push(campo('donde', a.tipo === 'tocar' ? 'Texto del botón o #id' : 'Nombre del campo o #id'));
    if (a.tipo === 'escribir') campos.push(campo('texto', 'Qué escribir'));
    if (a.tipo === 'bajar') campos.push(campo('texto', 'Píxeles (opcional)'));
    if (a.tipo === 'esperar') campos.push(campo('texto', 'Segundos'));
    if (a.tipo === 'abrir') campos.push(campo('donde', 'Página, ej. ventas.html'));
    caja.append(crear('div', { className: 'accion' }, sel, campos, boton('Quitar acción', () => { lista.splice(i, 1); repintar(); guardar(); }, 'enlace')));
  });
  caja.append(crear('button', { type: 'button', className: 'enlace', textContent: 'Agregar acción', onclick: () => { lista.push({ tipo: 'tocar', donde: '', texto: '' }); repintar(); guardar(); } }));
  return caja;
}
function pintarPrevias() { $('#previas').replaceChildren(editorAcciones(P.previas, pintarPrevias)); }
let abierta = null;
function pintarEscenas() {
  const max = MAX_ESCENAS[P.duracion];
  $('#notaEscenas').textContent = `En ${P.duracion} segundos caben ${max}.` + (P.escenas.length > max ? ` Las últimas ${P.escenas.length - max} no saldrán.` : '') + (P.origen === 'capturas' ? '' : ' Las acciones se hacen en tu sistema mientras se graba.');
  $('#escenas').replaceChildren(...P.escenas.map((e, i) => {
    const mover = (d) => { const [x] = P.escenas.splice(i, 1); P.escenas.splice(i + d, 0, x); pintarEscenas(); guardar(); };
    const campo = (k, t, m) => crear('label', {}, t, crear('input', { value: e[k] || '', maxLength: m, oninput: (ev) => { e[k] = ev.target.value; guardar(); } }));
    let extra;
    if (P.origen === 'capturas') {
      const s = crear('select', { onchange: () => { e.imagen = s.value; guardar(); } }, crear('option', { value: '', textContent: 'Elige una captura' }), ...nombresCapturas().map((n, k) => crear('option', { value: n, textContent: `Captura ${k + 1}`, selected: n === e.imagen })));
      extra = crear('label', {}, 'Captura', s);
    } else extra = editorAcciones((e.acciones ||= []), pintarEscenas);
    const d = crear('details', { className: i >= max ? 'sobra' : '', open: abierta === e, ontoggle: () => { if (d.open) abierta = e; else if (abierta === e) abierta = null; } },
      crear('summary', {}, crear('span', {}, e.titulo || 'Sin título', crear('small', { textContent: `Escena ${i + 1}` }))),
      campo('titulo', 'Título', 50), campo('texto', 'Texto', 90), extra,
      crear('div', { className: 'dobles' }, i > 0 && boton('Mover antes', () => mover(-1)), i < P.escenas.length - 1 && boton('Mover después', () => mover(1))),
      boton('Quitar escena', () => { P.escenas.splice(i, 1); pintarEscenas(); guardar(); }, 'enlace'));
    return d;
  }));
}
$('#masEscena').onclick = () => { abierta = { titulo: '', texto: '', acciones: [], imagen: '' }; P.escenas.push(abierta); pintarEscenas(); guardar(); $('#escenas').lastElementChild.querySelector('input').focus(); };

function pintarTodo() {
  for (const [id, r] of Object.entries(CAMPOS)) if (id !== 'inicio') { const [a, b] = r.split('.'); $('#' + id).value = (b ? P[a][b] : P[a]) || ''; }
  $('#beneficios').value = P.beneficios.join('\n'); $('#colorTexto').textContent = P.color; $('#quitarLogo').hidden = !P.logo;
  pintarOpciones(); pintarPrevias(); pintarEscenas(); pintarCargado(); pintarMiniaturas(); montarPrevia();
}

// ── Cargar el sistema ───────────────────────────────────────────────────
const IGNORAR = /(^|\/)(node_modules|\.git|\.idea|\.vscode|__MACOSX)(\/|$)|\.DS_Store$|(^|\/)\.env/;
const errorCarga = (m) => { $('#cargado').hidden = false; $('#resumen').className = 'mal'; $('#resumen').textContent = m; $('#inicio').parentElement.hidden = true; };
const bytes = async (f) => new Uint8Array(await f.arrayBuffer());

async function cargar(lista) {
  lista = [...lista]; if (!lista.length) return;
  try {
    if (lista.some((f) => /\.(rar|7z)$/i.test(f.name))) throw new Error('Los .rar y .7z no se pueden abrir aquí. Comprime la carpeta como .zip.');
    if (lista.some((f) => /\.apk$/i.test(f.name))) throw new Error('Un APK no se puede abrir en un navegador. Usa la opción «Capturas».');
    let m = {};
    if (lista.length === 1 && /\.zip$/i.test(lista[0].name)) {
      const d = await bytes(lista[0]);
      m = await new Promise((ok, mal) => unzip(d, { filter: (f) => !IGNORAR.test(f.name) && !f.name.endsWith('/') }, (e, r) => (e ? mal(new Error('El .zip está dañado o tiene contraseña.')) : ok(r))));
    } else for (const f of lista) { const n = f.webkitRelativePath || f.name; if (!IGNORAR.test(n)) m[n] = await bytes(f); }
    const raiz = Object.keys(m)[0]?.split('/')[0]; // quita la carpeta que envuelve todo
    if (raiz && Object.keys(m).every((n) => n.startsWith(raiz + '/'))) m = Object.fromEntries(Object.entries(m).map(([n, d]) => [n.slice(raiz.length + 1), d]));
    usarArchivos(m);
  } catch (e) { errorCarga(e.message); }
}
let cargandoEjemplo = false;
/** Al poner un sistema propio, los textos del ejemplo no deben quedarse. */
function soltarEjemplo() {
  if (!P.esEjemplo && P.gancho !== '¿Todavía anotas las ventas en un cuaderno?') return;
  const { origen, enlace, estilo, color, logo, formato, duracion, musica, pantalla } = P; P = { ...structuredClone(VACIO), origen, enlace, estilo, color, logo, formato, duracion, musica, pantalla };
}
$('#enlace').addEventListener('change', () => { const n = P.nombre; soltarEjemplo(); if (n !== P.nombre) { archivos = null; pintarTodo(); guardar(); } });
function usarArchivos(m) {
  const htmls = Object.keys(m).filter((n) => /\.html?$/i.test(n)).sort((a, b) => a.split('/').length - b.split('/').length || !/index\.html?$/i.test(a) - !/index\.html?$/i.test(b) || a.localeCompare(b));
  if (!htmls.length) { archivos = null; return errorCarga(Object.keys(m).some((n) => /\.php$/i.test(n)) ? 'Es un sistema en PHP: necesita un servidor. Usa la opción «Enlace» con el sistema publicado.' : 'No encontré ninguna página .html en lo que subiste.'); }
  if (Object.values(m).reduce((a, d) => a + d.length, 0) > 80 * 1024 * 1024) { archivos = null; return errorCarga('Son más de 80 MB. Quita videos, modelos o archivos que el sistema no necesite.'); }
  if (!cargandoEjemplo) soltarEjemplo(); archivos = m; reutilizar = null; P.inicio = htmls.includes(P.inicio) ? P.inicio : htmls[0];
  const c = colorPrincipal(m); if (c) P.color = c;
  if (!P.nombre) P.nombre = guionSimple(m, P.inicio).nombre.slice(0, 40);
  pintarTodo(); guardar();
}
function pintarCargado() {
  const listo = archivos || (reutilizar && P.origen === 'archivos');
  $('#cargado').hidden = !listo; if (!listo) return;
  $('#resumen').className = 'bien'; $('#inicio').parentElement.hidden = !archivos;
  if (!archivos) { $('#resumen').textContent = 'Se usará el código del video anterior.'; return; }
  const n = Object.keys(archivos).length;
  $('#resumen').textContent = `${n} ${n === 1 ? 'archivo cargado' : 'archivos cargados'}.`;
  $('#inicio').replaceChildren(...Object.keys(archivos).filter((x) => /\.html?$/i.test(x)).map((x) => crear('option', { value: x, textContent: x, selected: x === P.inicio })));
}
const elegir = (boton, campo, f) => { $(boton).onclick = () => $(campo).click(); $(campo).onchange = async (e) => { const l = [...e.target.files]; e.target.value = ''; await f(l); }; };
elegir('#elegirArchivos', '#fArchivos', cargar); elegir('#elegirCarpeta', '#fCarpeta', cargar);
const zona = $('#soltar');
zona.ondragover = (e) => { e.preventDefault(); zona.classList.add('encima'); }; zona.ondragleave = () => zona.classList.remove('encima');
zona.ondrop = (e) => { e.preventDefault(); zona.classList.remove('encima'); cargar(e.dataTransfer.files); };
$('#ejemplo').onclick = async () => {
  const d = new Uint8Array(await (await fetch('ejemplo/index.html')).arrayBuffer());
  P = { ...structuredClone(VACIO), esEjemplo: true, nombre: 'Mi Bodega', descripcion: 'Ventas e inventario para bodegas.', gancho: '¿Todavía anotas las ventas en un cuaderno?', lema: 'Vende rápido y controla tu inventario desde el teléfono',
    escenas: [
      { titulo: 'Cobra en segundos', texto: 'Toca los productos y el total se calcula solo', acciones: [{ tipo: 'tocar', donde: 'Harina de maíz' }, { tipo: 'tocar', donde: 'Café 500 g' }, { tipo: 'tocar', donde: '#cobrar' }] },
      { titulo: 'Tu inventario al día', texto: 'Busca cualquier producto y mira cuánto queda', acciones: [{ tipo: 'esperar', texto: '1' }, { tipo: 'tocar', donde: 'Inventario' }, { tipo: 'escribir', donde: 'Buscar producto', texto: 'café' }] },
      { titulo: 'Mira cómo va la semana', texto: 'Reportes claros, sin hacer cuentas', acciones: [{ tipo: 'tocar', donde: 'Reporte' }] }],
    beneficios: ['Funciona en teléfono y PC', 'Avisa cuando queda poco', 'Reporte semanal'], cierre: { titulo: 'Empieza a vender mejor', boton: 'Pide tu demo', contacto: '', precio: '' } };
  cargandoEjemplo = true; usarArchivos({ 'index.html': d }); cargandoEjemplo = false;
};

const nombresCapturas = () => (capturas.length ? capturas.map((c) => c.nombre) : Object.keys(reutilizar || {}).filter((n) => n.startsWith('capturas/')).map((n) => n.slice(9)));
elegir('#elegirCapturas', '#fCapturas', async (l) => {
  capturas.forEach((c) => URL.revokeObjectURL(c.url)); reutilizar = null;
  capturas = await Promise.all(l.slice(0, 18).map(async (f, i) => ({ nombre: `${i + 1}${(f.name.match(/\.\w+$/) || ['.png'])[0].toLowerCase()}`, datos: await bytes(f), url: URL.createObjectURL(f) })));
  capturas.forEach((c, i) => { (P.escenas[i] ||= { titulo: '', texto: '', acciones: [] }).imagen = c.nombre; });
  pintarMiniaturas(); pintarEscenas(); guardar();
});
function pintarMiniaturas() { $('#miniaturas').replaceChildren(...capturas.map((c, i) => crear('img', { src: c.url, alt: `Captura ${i + 1}` }))); }

elegir('#elegirLogo', '#fLogo', async ([f]) => {
  if (!f) return;
  const u = URL.createObjectURL(f), i = new Image(); i.src = u;
  try { await i.decode(); } catch { return; }
  const k = Math.min(1, 700 / Math.max(i.naturalWidth || 700, i.naturalHeight || 700)), c = crear('canvas', { width: (i.naturalWidth || 700) * k, height: (i.naturalHeight || 700) * k });
  c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); P.logo = c.toDataURL('image/png'); URL.revokeObjectURL(u);
  $('#quitarLogo').hidden = false; guardar();
});
$('#quitarLogo').onclick = () => { P.logo = ''; $('#quitarLogo').hidden = true; guardar(); };

// ── Guion ───────────────────────────────────────────────────────────────
const TX = (v, n) => String(v ?? '').trim().slice(0, n);
const acciones = (l) => (Array.isArray(l) ? l : []).filter((a) => TIPOS[a?.tipo]).slice(0, 6).map((a) => ({ tipo: a.tipo, donde: TX(a.donde, 120), texto: TX(a.texto, 120) }));
function aplicarGuion(g) {
  P.nombre ||= TX(g.nombre, 40); P.gancho = TX(g.gancho, 90); P.lema = TX(g.lema, 90);
  P.escenas = (Array.isArray(g.escenas) ? g.escenas : []).slice(0, 18).map((e, i) => ({ titulo: TX(e.titulo, 50), texto: TX(e.texto, 90), acciones: acciones(e.acciones), imagen: nombresCapturas()[i] || '' }));
  P.beneficios = (Array.isArray(g.beneficios) ? g.beneficios : []).slice(0, 4).map((b) => TX(b, 50)).filter(Boolean);
  P.cierre = { ...P.cierre, titulo: TX(g.cierre?.titulo, 70), boton: TX(g.cierre?.boton, 28) };
  if (g.previas?.length && !P.previas.length) P.previas = acciones(g.previas);
  if (g.preparacion && !P.preparacion.trim()) P.preparacion = TX(g.preparacion, 20000);
  pintarTodo(); guardar();
}
const decir = (t, mal) => { $('#iaNota').className = mal ? 'mal' : 'nota'; $('#iaNota').textContent = t; };
$('#escribirIA').onclick = async (e) => {
  if (!hayIA()) { decir('Falta la clave de una IA. '); $('#iaNota').append(crear('a', { href: '#ajustes', textContent: 'Agrégala en Ajustes' }), ' o ármalo sin IA.'); return; }
  if (!archivos && !P.descripcion.trim()) return decir('Carga el código o describe el sistema en el paso 1 para que la IA sepa de qué trata.', true);
  e.target.disabled = true;
  try {
    const n = P.origen === 'capturas' && nombresCapturas().length ? Math.min(nombresCapturas().length, MAX_ESCENAS[P.duracion]) : { 15: 2, 30: 4, 45: 5, 60: 7, 90: 10, 120: 13 }[P.duracion];
    aplicarGuion(await guionIA({ codigo: P.origen === 'archivos' && archivos ? resumirCodigo(archivos, P.inicio) : '', proyecto: P, escenas: n, avisar: decir }));
    decir('Guion listo. Revísalo y corrige lo que quieras.' + (P.preparacion || P.previas.length ? ' También hay pasos o datos de ejemplo en el paso 1: revísalos.' : ''));
  } catch (x) { decir(x.message, true); } finally { e.target.disabled = false; }
};
$('#escribirSolo').onclick = () => {
  const g = guionSimple(archivos || {}, P.inicio, P.nombre);
  if (P.origen === 'capturas') g.escenas = nombresCapturas().map(() => ({ titulo: '', texto: '', acciones: [] }));
  aplicarGuion(g); decir('Tomé los nombres de tus menús y botones. Cambia los títulos por frases que vendan.');
};

// ── Vista previa ────────────────────────────────────────────────────────
const marco = $('#compositor'); let compositor = null, dur = 0, sonido = null, corriendo = false, t0 = 0, pos = 0, montando = null, otra = false;
const mezcla = new Audio();
addEventListener('message', (e) => { if (e.source === marco.contentWindow && e.data === 'compositor-listo') { compositor = marco.contentWindow; montarPrevia(); } });
if (marco.contentWindow?.listo) compositor = marco.contentWindow;
async function montarPrevia() {
  if (!compositor?.montar) return;
  if (montando) { otra = true; return; }
  montando = (async () => {
    parar();
    const p = structuredClone(P); if (!p.escenas.length) p.escenas = [{ titulo: 'Tu primera escena', texto: 'Los textos salen del guion' }];
    const M = medidas(p.formato, p.pantalla); marco.style.width = M.W + 'px'; marco.style.height = M.H + 'px';
    $('#visor').classList.toggle('alto', M.vertical); $('#visor').style.aspectRatio = `${M.W} / ${M.H}`; escalar();
    dur = (await compositor.montar(p)).dur; sonido = null;
    // En reposo se muestra la primera escena, que es lo más representativo.
    const e = planificar(p).partes.find((x) => x.tipo === 'escena'); pos = e.t0 + Math.min(2, e.dur * 0.6); await mostrar();
  })().catch(console.error);
  await montando; montando = null; if (otra) { otra = false; montarPrevia(); }
}
function escalar() { const M = medidas(P.formato, P.pantalla), w = $('#visor').clientWidth; if (w) marco.style.transform = `scale(${w / M.W})`; }
new ResizeObserver(escalar).observe($('#visor'));
async function mostrar() { $('#linea').value = (pos / (dur || 1)) * 1000; $('#reloj').textContent = reloj(pos); await compositor?.ir(Math.min(pos, dur - 0.01)); }
function parar() { corriendo = false; mezcla.pause(); $('#reproducir').textContent = 'Reproducir'; }
$('#reproducir').onclick = async () => {
  if (corriendo) return parar();
  if (!compositor) return;
  if (!sonido) { $('#reproducir').textContent = 'Preparando…'; const q = planificar(P.escenas.length ? P : { ...P, escenas: [{}] }); if (mezcla.src) URL.revokeObjectURL(mezcla.src); sonido = mezcla.src = URL.createObjectURL(new Blob([await enTaller('generar', { dur: q.dur, tipo: P.musica, cortes: q.cortes }, true)], { type: 'audio/wav' })); pos = 0; }
  if (pos > dur - 0.2) pos = 0;
  corriendo = true; $('#reproducir').textContent = 'Pausar';
  mezcla.currentTime = pos; await mezcla.play().catch(() => {}); t0 = performance.now() - pos * 1000;
  const paso1 = async () => { if (!corriendo) return; pos = mezcla.paused ? (performance.now() - t0) / 1000 : mezcla.currentTime; if (pos >= dur - 0.05 || mezcla.ended) { pos = dur - 0.05; await mostrar(); return parar(); } await mostrar(); requestAnimationFrame(paso1); };
  requestAnimationFrame(paso1);
};
$('#linea').oninput = (e) => { parar(); pos = (e.target.value / 1000) * dur; mostrar(); };

// ── Pasos ───────────────────────────────────────────────────────────────
function irA(n) {
  if (paso === 3 && n !== 3) parar();
  paso = n; $('[data-vista=sistema]').dataset.paso = n;
  $$('[data-hoja]').forEach((s) => (s.hidden = +s.dataset.hoja !== n));
  [...$('#pasos').children].forEach((b, i) => { b.className = i + 1 < n ? 'hecho' : ''; i + 1 === n ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); });
  $('#atras').hidden = n === 1; pintarPie(); if (n === 4) revisar(); escalar(); scrollTo(0, 0);
}
function pintarPie() {
  const b = $('#siguiente'); b.classList.toggle('crear', paso === 4);
  b.textContent = paso < 4 ? 'Siguiente' : trabajando ? 'Creando…' : 'Crear video'; b.disabled = paso === 4 && (trabajando || pendientes().some((x) => x.falta));
}
$('#pasos').append(...['Sistema', 'Guion', 'Estilo', 'Video'].map((t, i) => boton(t, () => irA(i + 1), '')));
$('#atras').onclick = () => irA(paso - 1);
$('#siguiente').onclick = () => { if (paso < 4) return irA(paso + 1); crearVideo(); };

function pendientes() {
  const l = [], falta = (t, n) => l.push({ t, falta: true, n }), bien = (t, n) => l.push({ t, n });
  if (P.origen === 'archivos') archivos || reutilizar?.['entrada.zip'] ? bien('Código cargado', 1) : falta('Falta cargar el código', 1);
  if (P.origen === 'enlace') /^https?:\/\/.+\../.test(P.enlace) ? bien(P.enlace, 1) : falta('Falta el enlace, con https://', 1);
  const max = MAX_ESCENAS[P.duracion], n = Math.min(P.escenas.length, max);
  if (P.origen === 'capturas') { const ok = P.escenas.length && P.escenas.slice(0, max).every((e) => nombresCapturas().includes(e.imagen)); ok ? bien('Capturas asignadas', 2) : falta('Cada escena necesita su captura', nombresCapturas().length ? 2 : 1); }
  P.nombre.trim() ? bien(P.nombre, 1) : falta('Falta el nombre del sistema', 1);
  n ? bien(`${n} ${n === 1 ? 'escena' : 'escenas'}, ${P.duracion} segundos`, 2) : falta('Falta el guion', 2);
  if (P.escenas.slice(0, max).some((e) => !e.titulo.trim())) falta('Hay escenas sin título', 2);
  if (!P.cierre.contacto.trim()) l.push({ t: 'Sin contacto en el cierre: el cliente no sabrá a dónde escribir', n: 2 });
  if (!puedeGrabar()) l.push({ t: 'Este tipo de video necesita una invitación. Pide el enlace a quien te compartió Claqueta.', falta: true, dueno: true });
  return l;
}
function revisar() {
  $('#listaRevision').replaceChildren(crear('ul', { className: 'revision' }, ...pendientes().map((x) => crear('li', {}, crear('span', { textContent: x.t, className: x.falta ? 'mal' : '' }), x.dueno && crear('a', { href: '#admin', className: 'enlace', textContent: 'Soy el dueño' }), x.n && boton(x.falta ? 'Completar' : 'Cambiar', () => irA(x.n), 'enlace')))));
  pintarPie();
}

// ── Crear y seguir el video ─────────────────────────────────────────────
const progreso = (t, v) => { $('#progreso').hidden = false; $('#resultado').hidden = true; $('#pasoActual').textContent = t; $('#barra').value = v; };
function fallo(m) { trabajando = false; pintarPie(); $('#progreso').hidden = true; $('#resultado').hidden = false; $('#resultado').replaceChildren(crear('p', { className: 'mal', textContent: m })); }

async function crearVideo() {
  if (trabajando) return;
  trabajando = true; pintarPie(); $('#brazo').classList.remove('golpe'); void $('#brazo').offsetWidth; $('#brazo').classList.add('golpe');
  try {
    progreso('Preparando los archivos', 1);
    const env = {};
    if (P.origen === 'archivos') {
      if (archivos) {
        const d = await new Promise((ok, mal) => zip(archivos, { level: 6 }, (e, r) => (e ? mal(e) : ok(r))));
        if (d.length > LIMITE) throw new Error(`El sistema comprimido pesa ${Math.round(d.length / 1048576)} MB y el máximo es 25. Quita videos, modelos o imágenes pesadas.`);
        env['entrada.zip'] = d;
      } else env['entrada.zip'] = reutilizar['entrada.zip'];
    } else if (P.origen === 'capturas') { if (capturas.length) for (const c of capturas) env['capturas/' + c.nombre] = c.datos; else Object.assign(env, Object.fromEntries(Object.entries(reutilizar).filter(([n]) => n.startsWith('capturas/')))); }
    env['proyecto.json'] = new TextEncoder().encode(JSON.stringify(P));
    const id = await servidor.crear(env, (t) => progreso(t, 2));
    progreso('Encendiendo la cámara', 3);
    seguir(id);
  } catch (e) { fallo(e.message); }
}
function seguir(id) {
  clearTimeout(vigilando); trabajando = true; pintarPie(); memoria.guardar('enCurso', id);
  const inicio = Date.now(); let fallos = 0;
  const mirar = async () => {
    try {
      const e = await servidor.estado(id); fallos = 0;
      if (e?.listo) { memoria.guardar('enCurso', null); progreso('Descargando el video', 100); const b = await servidor.video(id); trabajando = false; pintarPie(); return mostrarVideo(b, e); }
      if (e?.error) { memoria.guardar('enCurso', null); fallo(e.error); if (e.avisos?.length) $('#resultado').append(avisos(e.avisos)); return; }
      if (e) progreso(e.paso, e.avance);
      else if (Date.now() - inicio > 5 * 60000) { memoria.guardar('enCurso', null); return fallo('El servidor no ha empezado después de 5 minutos. Inténtalo otra vez más tarde.'); }
    } catch (x) { if (x.estado === 401 || ++fallos > 5) return fallo(x.message + ' El video sigue en proceso: míralo luego en «Mis videos».'); }
    vigilando = setTimeout(mirar, 6000);
  };
  mirar();
}
const avisos = (l) => crear('div', {}, crear('p', { textContent: 'Esto no salió como decía el guion:' }), crear('ul', { className: 'avisos' }, ...l.map((a) => crear('li', { textContent: a }))));
function mostrarVideo(blob, e) { $('#progreso').hidden = true; const c = $('#resultado'); c.hidden = false; c.replaceChildren(fichaVideo(blob, P.nombre), e.avisos?.length ? avisos(e.avisos) : ''); c.scrollIntoView({ block: 'start' }); }

export async function reabrirSistema(id, p) {
  reutilizar = await servidor.archivos(id); archivos = null; capturas = []; P = { ...structuredClone(VACIO), ...p }; pintarTodo(); memoria.guardar('borrador', P); irA(2);
}
let iniciado = false;
export function entrar() {
  if (paso === 4) revisar(); escalar(); if (iniciado) return; iniciado = true;
  const pend = memoria.leer('enCurso'); if (pend && puedeGrabar()) { irA(4); progreso('Buscando el video en proceso', 3); seguir(pend); }
}
export const salir = () => parar();
if (P.origen === 'enlace') soltarEjemplo();
pintarTodo(); irA(1);
