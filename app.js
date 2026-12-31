import { unzip, zip } from './lib/fflate.js';
import { medidas, MAX_ESCENAS, planificar } from './video/plan.js';
import { generar, wav } from './video/musica.js';
import { resumirCodigo, colorPrincipal, guionSimple, guionIA } from './analizar.js';
import { GitHub } from './github.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const crear = (tag, props = {}, ...hijos) => { const e = Object.assign(document.createElement(tag), props); e.append(...hijos.filter((x) => x != null)); return e; };
const memoria = { leer(k) { try { return JSON.parse(localStorage.getItem('claqueta.' + k)); } catch { return null; } }, guardar(k, v) { try { localStorage.setItem('claqueta.' + k, JSON.stringify(v)); } catch { /* sin espacio o modo privado */ } } };
const REPO = `${location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : 'Miller1313'}/claqueta-videos`;
const LIMITE = 25 * 1024 * 1024;

const VACIO = { origen: 'archivos', inicio: '', enlace: '', nombre: '', descripcion: '', pantalla: 'telefono', previas: [], preparacion: '', gancho: '', lema: '', escenas: [], beneficios: [], cierre: { titulo: '', boton: '', contacto: '', precio: '' }, estilo: 'tecnologico', color: '#3355ff', logo: '', formato: 'vertical', duracion: 30, musica: 'pulso' };
let P = { ...structuredClone(VACIO), ...(memoria.leer('borrador') || {}) };
let conexion = { repo: REPO, token: '', gemini: '', ...(memoria.leer('conexion') || {}) };
let archivos = null;       // código cargado { ruta: bytes }
let capturas = [];         // [{ nombre, datos, url }]
let reutilizar = null;     // archivos de un video anterior { ruta: {sha} }
let paso = 1, vigilando = null, trabajando = false;

const github = () => { if (!conexion.token) { abrirConexion(); throw new Error('Falta la clave de GitHub.'); } return new GitHub(conexion.repo || REPO, conexion.token); };
let tGuardar; const guardar = () => { clearTimeout(tGuardar); tGuardar = setTimeout(() => { memoria.guardar('borrador', P); montarPrevia(); }, 350); };

// ── Campos simples ──────────────────────────────────────────────────────
const CAMPOS = { nombre: 'nombre', descripcion: 'descripcion', pantalla: 'pantalla', enlace: 'enlace', inicio: 'inicio', preparacion: 'preparacion', gancho: 'gancho', lema: 'lema', color: 'color', cierreTitulo: 'cierre.titulo', cierreBoton: 'cierre.boton', cierrePrecio: 'cierre.precio', cierreContacto: 'cierre.contacto' };
for (const [id, r] of Object.entries(CAMPOS)) $('#' + id).addEventListener('input', (e) => { const [a, b] = r.split('.'); if (b) P[a][b] = e.target.value; else P[a] = e.target.value; if (id === 'color') $('#colorTexto').textContent = P.color; guardar(); });
$('#beneficios').addEventListener('input', (e) => { P.beneficios = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 4); guardar(); });

const OPCIONES = {
  origen: [['archivos', 'Código'], ['enlace', 'Enlace'], ['capturas', 'Capturas']],
  estilo: [['elegante', 'Elegante'], ['tecnologico', 'Tecnológico'], ['energico', 'Enérgico']],
  formato: [['vertical', 'Vertical (Reels, Estados, TikTok)'], ['horizontal', 'Horizontal (YouTube, web)']],
  duracion: [[15, '15 s'], [30, '30 s'], [60, '60 s']],
  musica: [['pulso', 'Pulso moderno'], ['fiesta', 'Ritmo alegre'], ['calma', 'Calma'], ['ninguna', 'Sin música']],
};
for (const [k, ops] of Object.entries(OPCIONES)) {
  const g = $('#' + k);
  for (const [v, t] of ops) g.append(crear('button', { type: 'button', textContent: t, onclick: () => { P[k] = v; pintarOpciones(); pintarEscenas(); guardar(); } }));
  g.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const b = [...g.children], n = b[(b.indexOf(document.activeElement) + d + b.length) % b.length]; n.focus(); n.click(); });
}
function pintarOpciones() {
  for (const [k, ops] of Object.entries(OPCIONES)) [...$('#' + k).children].forEach((b, i) => { const si = ops[i][0] === P[k]; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', si); b.tabIndex = si ? 0 : -1; });
  $$('[data-si]').forEach((e) => (e.hidden = e.dataset.si !== P.origen)); $$('[data-no]').forEach((e) => (e.hidden = e.dataset.no === P.origen));
}

// ── Acciones y escenas ──────────────────────────────────────────────────
const TIPOS = { tocar: 'Tocar', escribir: 'Escribir', bajar: 'Bajar', esperar: 'Esperar', abrir: 'Abrir' };
function editorAcciones(lista, repintar) {
  const caja = crear('div');
  lista.forEach((a, i) => {
    const sel = crear('select', { ariaLabel: 'Acción' }, ...Object.entries(TIPOS).map(([v, t]) => crear('option', { value: v, textContent: t, selected: v === a.tipo })));
    sel.onchange = () => { a.tipo = sel.value; repintar(); guardar(); };
    const campo = (k, ph) => crear('input', { value: a[k] || '', placeholder: ph, ariaLabel: ph, autocapitalize: 'off', oninput: (e) => { a[k] = e.target.value; guardar(); } });
    const campos = crear('div', { className: 'campos' });
    if (a.tipo === 'tocar' || a.tipo === 'escribir') campos.append(campo('donde', a.tipo === 'tocar' ? 'Texto del botón o #id' : 'Nombre del campo o #id'));
    if (a.tipo === 'escribir') campos.append(campo('texto', 'Qué escribir'));
    if (a.tipo === 'bajar') campos.append(campo('texto', 'Píxeles (opcional)'));
    if (a.tipo === 'esperar') campos.append(campo('texto', 'Segundos'));
    if (a.tipo === 'abrir') campos.append(campo('donde', 'Página, ej. ventas.html'));
    caja.append(crear('div', { className: 'accion' }, sel, campos, crear('button', { type: 'button', className: 'icono', textContent: 'Quitar', onclick: () => { lista.splice(i, 1); repintar(); guardar(); } })));
  });
  caja.append(crear('button', { type: 'button', className: 'enlace', textContent: 'Agregar acción', onclick: () => { lista.push({ tipo: 'tocar', donde: '', texto: '' }); repintar(); guardar(); } }));
  return caja;
}
function pintarPrevias() { $('#previas').replaceChildren(editorAcciones(P.previas, pintarPrevias)); }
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
    return crear('div', { className: 'escena' + (i >= max ? ' sobra' : '') },
      crear('div', { className: 'cab' }, crear('span', { textContent: `Escena ${i + 1}` }),
        i ? crear('button', { type: 'button', className: 'icono', textContent: 'Subir', onclick: () => mover(-1) }) : null,
        i < P.escenas.length - 1 ? crear('button', { type: 'button', className: 'icono', textContent: 'Bajar', onclick: () => mover(1) }) : null,
        crear('button', { type: 'button', className: 'icono', textContent: 'Quitar', onclick: () => { P.escenas.splice(i, 1); pintarEscenas(); guardar(); } })),
      campo('titulo', 'Título', 50), campo('texto', 'Texto', 90), extra);
  }));
}
$('#masEscena').onclick = () => { P.escenas.push({ titulo: '', texto: '', acciones: [], imagen: '' }); pintarEscenas(); guardar(); $('#escenas').lastElementChild.querySelector('input').focus(); };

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
function usarArchivos(m) {
  const htmls = Object.keys(m).filter((n) => /\.html?$/i.test(n)).sort((a, b) => a.split('/').length - b.split('/').length || !/index\.html?$/i.test(a) - !/index\.html?$/i.test(b) || a.localeCompare(b));
  if (!htmls.length) { archivos = null; return errorCarga(Object.keys(m).some((n) => /\.php$/i.test(n)) ? 'Es un sistema en PHP: necesita un servidor. Usa la opción «Enlace» con el sistema publicado.' : 'No encontré ninguna página .html en lo que subiste.'); }
  if (Object.values(m).reduce((a, d) => a + d.length, 0) > 80 * 1024 * 1024) { archivos = null; return errorCarga('Son más de 80 MB. Quita videos, modelos o archivos que el sistema no necesite.'); }
  archivos = m; reutilizar = null; P.inicio = htmls.includes(P.inicio) ? P.inicio : htmls[0];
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
  P = { ...structuredClone(VACIO), nombre: 'Mi Bodega', descripcion: 'Ventas e inventario para bodegas.', gancho: '¿Todavía anotas las ventas en un cuaderno?', lema: 'Vende rápido y controla tu inventario desde el teléfono',
    escenas: [
      { titulo: 'Cobra en segundos', texto: 'Toca los productos y el total se calcula solo', acciones: [{ tipo: 'tocar', donde: 'Harina de maíz' }, { tipo: 'tocar', donde: 'Café 500 g' }, { tipo: 'tocar', donde: '#cobrar' }] },
      { titulo: 'Tu inventario al día', texto: 'Busca cualquier producto y mira cuánto queda', acciones: [{ tipo: 'esperar', texto: '1' }, { tipo: 'tocar', donde: 'Inventario' }, { tipo: 'escribir', donde: 'Buscar producto', texto: 'café' }] },
      { titulo: 'Mira cómo va la semana', texto: 'Reportes claros, sin hacer cuentas', acciones: [{ tipo: 'tocar', donde: 'Reporte' }] }],
    beneficios: ['Funciona en teléfono y PC', 'Avisa cuando queda poco', 'Reporte semanal'], cierre: { titulo: 'Empieza a vender mejor', boton: 'Pide tu demo', contacto: '', precio: '' } };
  usarArchivos({ 'index.html': d });
};

const nombresCapturas = () => (capturas.length ? capturas.map((c) => c.nombre) : Object.keys(reutilizar || {}).filter((n) => n.startsWith('capturas/')).map((n) => n.slice(9)));
elegir('#elegirCapturas', '#fCapturas', async (l) => {
  capturas.forEach((c) => URL.revokeObjectURL(c.url)); reutilizar = null;
  capturas = await Promise.all(l.slice(0, 9).map(async (f, i) => ({ nombre: `${i + 1}${(f.name.match(/\.\w+$/) || ['.png'])[0].toLowerCase()}`, datos: await bytes(f), url: URL.createObjectURL(f) })));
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
  P.escenas = (Array.isArray(g.escenas) ? g.escenas : []).slice(0, 9).map((e, i) => ({ titulo: TX(e.titulo, 50), texto: TX(e.texto, 90), acciones: acciones(e.acciones), imagen: nombresCapturas()[i] || '' }));
  P.beneficios = (Array.isArray(g.beneficios) ? g.beneficios : []).slice(0, 4).map((b) => TX(b, 50)).filter(Boolean);
  P.cierre = { ...P.cierre, titulo: TX(g.cierre?.titulo, 70), boton: TX(g.cierre?.boton, 28) };
  if (g.previas?.length && !P.previas.length) P.previas = acciones(g.previas);
  if (g.preparacion && !P.preparacion.trim()) P.preparacion = TX(g.preparacion, 20000);
  pintarTodo(); guardar();
}
const decir = (t, mal) => { $('#iaNota').className = mal ? 'mal' : 'nota'; $('#iaNota').textContent = t; };
$('#escribirIA').onclick = async (e) => {
  if (!conexion.gemini) { abrirConexion(); return decir('Pega tu clave gratis de Gemini en Conexión, o usa «Armarlo sin IA».'); }
  if (!archivos && !P.descripcion.trim()) return decir('Carga el código o describe el sistema en el paso 1 para que la IA sepa de qué trata.', true);
  e.target.disabled = true;
  try {
    const n = P.origen === 'capturas' && nombresCapturas().length ? Math.min(nombresCapturas().length, MAX_ESCENAS[P.duracion]) : { 15: 2, 30: 4, 60: 7 }[P.duracion];
    aplicarGuion(await guionIA({ clave: conexion.gemini, codigo: P.origen === 'archivos' && archivos ? resumirCodigo(archivos, P.inicio) : '', proyecto: P, escenas: n, avisar: decir }));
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
async function mostrar() { $('#linea').value = (pos / (dur || 1)) * 1000; $('#reloj').textContent = `0:${String(Math.floor(pos)).padStart(2, '0')}`.replace('0:60', '1:00'); await compositor?.ir(Math.min(pos, dur - 0.01)); }
function parar() { corriendo = false; mezcla.pause(); $('#reproducir').textContent = 'Reproducir'; }
$('#reproducir').onclick = async () => {
  if (corriendo) return parar();
  if (!compositor) return;
  if (!sonido) { const q = planificar(P.escenas.length ? P : { ...P, escenas: [{}] }); if (mezcla.src) URL.revokeObjectURL(mezcla.src); sonido = mezcla.src = URL.createObjectURL(new Blob([wav(generar({ dur: q.dur, tipo: P.musica, cortes: q.cortes }))], { type: 'audio/wav' })); pos = 0; }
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
  paso = n; document.body.dataset.paso = n;
  $$('[data-hoja]').forEach((s) => (s.hidden = +s.dataset.hoja !== n));
  $$('#pasos button').forEach((b) => (+b.dataset.paso === n ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  $('#atras').hidden = n === 1; pintarPie(); if (n === 4) revisar(); escalar(); scrollTo(0, 0);
}
function pintarPie() {
  const b = $('#siguiente'); b.classList.toggle('crear', paso === 4);
  b.textContent = paso < 4 ? 'Siguiente' : trabajando ? 'Creando…' : 'Crear video'; b.disabled = paso === 4 && (trabajando || pendientes().some((x) => x.falta));
}
$$('#pasos button').forEach((b) => (b.onclick = () => irA(+b.dataset.paso)));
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
  conexion.token ? bien('Conectado a GitHub', 0) : falta('Falta la clave de GitHub', 0);
  return l;
}
function revisar() {
  $('#listaRevision').replaceChildren(crear('ul', { className: 'revision' }, ...pendientes().map((x) => crear('li', {}, crear('span', { textContent: x.t, className: x.falta ? 'mal' : '' }), crear('button', { className: 'icono', type: 'button', textContent: x.falta ? 'Completar' : 'Cambiar', onclick: () => (x.n ? irA(x.n) : abrirConexion()) })))));
  pintarPie();
}

// ── Crear y seguir el video ─────────────────────────────────────────────
const progreso = (t, v) => { $('#progreso').hidden = false; $('#resultado').hidden = true; $('#pasoActual').textContent = t; $('#barra').value = v; };
function fallo(m) { trabajando = false; pintarPie(); $('#progreso').hidden = true; $('#resultado').hidden = false; $('#resultado').replaceChildren(crear('p', { className: 'mal', textContent: m })); }

async function crearVideo() {
  if (trabajando) return;
  trabajando = true; pintarPie(); $('#brazo').classList.remove('golpe'); void $('#brazo').offsetWidth; $('#brazo').classList.add('golpe');
  try {
    const gh = github(), f = new Date(), z = (n) => String(n).padStart(2, '0');
    const id = `video-${f.getFullYear()}${z(f.getMonth() + 1)}${z(f.getDate())}-${z(f.getHours())}${z(f.getMinutes())}${z(f.getSeconds())}`;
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
    await gh.crear(id, env, (t) => progreso(t, 2));
    progreso('Encendiendo la cámara en GitHub', 3);
    seguir(id);
  } catch (e) { fallo(e.message); }
}
function seguir(id) {
  clearTimeout(vigilando); trabajando = true; pintarPie(); memoria.guardar('enCurso', id);
  const inicio = Date.now(); let fallos = 0;
  const mirar = async () => {
    try {
      const e = await github().estado(id); fallos = 0;
      if (e?.listo) { memoria.guardar('enCurso', null); progreso('Descargando el video', 100); const b = await github().video(id); trabajando = false; pintarPie(); return mostrarVideo(id, b, e, $('#resultado')); }
      if (e?.error) { memoria.guardar('enCurso', null); fallo(e.error); if (e.avisos?.length) $('#resultado').append(avisos(e.avisos)); return; }
      if (e) progreso(e.paso, e.avance);
      else if (Date.now() - inicio > 5 * 60000) { memoria.guardar('enCurso', null); return fallo(`GitHub no ha empezado después de 5 minutos. Abre github.com/${conexion.repo}/actions y revisa que Actions esté activado.`); }
    } catch (x) { if (x.estado === 401 || ++fallos > 5) return fallo(x.message + ' El video sigue en proceso: míralo luego en «Mis videos».'); }
    vigilando = setTimeout(mirar, 6000);
  };
  mirar();
}
const avisos = (l) => crear('div', {}, crear('p', { textContent: 'Esto no salió como decía el guion:' }), crear('ul', { className: 'avisos' }, ...l.map((a) => crear('li', { textContent: a }))));
function mostrarVideo(id, blob, e, caja) {
  const url = URL.createObjectURL(blob), nombre = `${(P.nombre || 'video').normalize('NFD').replace(/[^\w -]/g, '').trim().replace(/ +/g, '-') || 'video'}-${id.slice(6)}.mp4`;
  const archivo = new File([blob], nombre, { type: 'video/mp4' });
  $('#progreso').hidden = true; caja.hidden = false;
  caja.replaceChildren(crear('video', { src: url, controls: true, playsInline: true }),
    crear('div', { className: 'fila' }, crear('button', { className: 'btn', textContent: 'Descargar', onclick: () => crear('a', { href: url, download: nombre }).click() }),
      navigator.canShare?.({ files: [archivo] }) ? crear('button', { className: 'btn claro', textContent: 'Compartir', onclick: () => navigator.share({ files: [archivo] }).catch(() => {}) }) : null),
    e.avisos?.length ? avisos(e.avisos) : '');
  caja.scrollIntoView({ block: 'start' });
}

// ── Mis videos ──────────────────────────────────────────────────────────
$('#abrirVideos').onclick = async () => {
  let gh; try { gh = github(); } catch { return; }
  const caja = $('#videos'); $('#dVideos').showModal(); caja.replaceChildren(crear('p', { textContent: 'Buscando…' }));
  try {
    const ids = (await gh.listar()).slice(0, 20);
    if (!ids.length) return caja.replaceChildren(crear('p', { textContent: 'Aún no hay videos. El primero que crees aparecerá aquí.' }));
    caja.replaceChildren(...await Promise.all(ids.map(async (id) => {
      const [e, p] = await Promise.all([gh.estado(id).catch(() => null), gh.leer(id, 'proyecto.json').then((r) => r.json()).catch(() => ({}))]);
      const m = id.match(/(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)/) || [], ver = crear('div'), nota = crear('span', { className: 'nota', textContent: `${m[3]}/${m[2]}/${m[1]}, ${m[4]}:${m[5]}. ` + (e?.listo ? `${e.segundos} s, ${(e.bytes / 1048576).toFixed(1)} MB` : e?.error ? `No se completó: ${e.error}` : e ? `${e.paso} (${e.avance} %)` : 'En espera') });
      const fila = crear('div', { className: 'video' }, crear('strong', { textContent: p.nombre || id }), nota,
        crear('div', { className: 'fila' },
          e?.listo ? crear('button', { className: 'btn', textContent: 'Ver', onclick: async (ev) => { ev.target.disabled = true; try { mostrarVideo(id, await gh.video(id), e, ver); } catch (x) { nota.textContent = x.message; ev.target.disabled = false; } } }) : null,
          p.nombre ? crear('button', { className: 'btn claro', textContent: 'Editar y repetir', onclick: () => reabrir(gh, id, p).catch((x) => (nota.textContent = x.message)) }) : null,
          crear('button', { className: 'icono', textContent: 'Borrar', onclick: async (ev) => { if (ev.target.dataset.si) { try { await gh.borrar(id); fila.remove(); } catch (x) { nota.textContent = x.message; } } else { ev.target.dataset.si = 1; ev.target.textContent = 'Sí, borrar para siempre'; } } })), ver);
      return fila;
    })));
  } catch (x) { caja.replaceChildren(crear('p', { className: 'mal', textContent: x.message })); }
};
$('#dVideos').addEventListener('close', () => $('#videos').replaceChildren());
async function reabrir(gh, id, p) {
  const h = await gh.hojas(id);
  reutilizar = Object.fromEntries(h.filter((x) => x.path === 'entrada.zip' || (x.path.startsWith('capturas/') && x.type === 'blob')).map((x) => [x.path, { sha: x.sha }]));
  archivos = null; capturas = []; P = { ...structuredClone(VACIO), ...p }; pintarTodo(); memoria.guardar('borrador', P); $('#dVideos').close(); irA(2);
}

// ── Conexión ────────────────────────────────────────────────────────────
function abrirConexion() {
  $('#token').value = conexion.token; $('#repo').value = conexion.repo; $('#gemini').value = conexion.gemini; $('#pruebaConexion').textContent = '';
  $('#crearClave').href = `https://github.com/settings/personal-access-tokens/new?name=Claqueta&description=Crear+videos&target_name=${encodeURIComponent(conexion.repo.split('/')[0])}&contents=write`;
  if (!$('#dConexion').open) $('#dConexion').showModal();
}
$('#abrirConexion').onclick = abrirConexion;
$('#guardarConexion').onclick = async (e) => {
  e.preventDefault(); const s = $('#pruebaConexion'); s.className = '';
  conexion = { token: $('#token').value.trim(), repo: $('#repo').value.trim() || REPO, gemini: $('#gemini').value.trim() }; memoria.guardar('conexion', conexion);
  if (!conexion.token) { s.textContent = 'Guardado. Falta la clave de GitHub para crear videos.'; return; }
  s.textContent = 'Probando…';
  try { s.textContent = await github().probar(); } catch (x) { s.className = 'mal'; s.textContent = x.message; }
  if (paso === 4) revisar();
};
$('#dConexion').addEventListener('close', () => { if (paso === 4) revisar(); });

pintarTodo(); irA(1);
const pend = memoria.leer('enCurso'); if (pend && conexion.token) { irA(4); progreso('Buscando el video en proceso', 3); seguir(pend); }
