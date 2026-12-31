// Entrada de la web: qué pantalla se ve, ajustes, mis videos y administración.
import { $, $$, crear, boton, memoria, almacen, avisar, fichaVideo } from './util.js';
import { PROVEEDORES, ajustesIA, guardarIA, preguntar } from './ia.js';
import { servidor, acceso, ponerAcceso, administrar, puedeGrabar } from './servidor.js';
import { claveDueno, ponerClaveDueno } from './directo.js';
import * as idea from './idea/vista.js';
import * as guion from './guion/vista.js';
import { BANCOS, clavesBancos, guardarBancos, probarBanco } from './guion/bancos.js';
import * as promo from './promo.js';
import { revisarApk } from './apk.js';

// La versión anterior guardaba aquí la clave de GitHub: ya no se usa. La de Gemini se conserva.
const vieja = memoria.leer('conexion');
if (vieja?.gemini) { const a = ajustesIA(); a.claves.gemini ||= vieja.gemini; guardarIA(a); memoria.guardar('conexion', vieja.token ? { token: vieja.token } : null); }

// ── Pantallas ───────────────────────────────────────────────────────────
const TITULOS = { inicio: 'Claqueta', idea: 'Desde una idea', guion: 'Desde un guion', sistema: 'Promocionar un sistema', videos: 'Mis videos', ajustes: 'Ajustes', admin: 'Invitados' };
const ENTRAR = { inicio: pintarInicio, idea: idea.entrar, guion: guion.entrar, sistema: promo.entrar, videos: pintarVideos, ajustes: pintarAjustes, admin: pintarAdmin };
let vista = null;
async function navegar() {
  const inv = location.hash.match(/^#invitacion=([\w-]+)/);
  if (inv) { history.replaceState(null, '', '#inicio'); try { const y = await servidor.yo(inv[1]); ponerAcceso(inv[1]); avisar(`Hola, ${y.nombre}. Tu invitación quedó activada.`); } catch (e) { avisar(e.message); } }
  const v = TITULOS[location.hash.slice(1)] ? location.hash.slice(1) : 'inicio';
  if (vista === 'idea' && v !== 'idea') idea.salir(); if (vista === 'guion' && v !== 'guion') guion.salir(); if (vista === 'sistema' && v !== 'sistema') promo.salir();
  vista = v; $$('[data-vista]').forEach((m) => (m.hidden = m.dataset.vista !== v));
  $('#titulo').textContent = TITULOS[v]; $('#volver').hidden = v === 'inicio'; document.title = v === 'inicio' ? 'Claqueta' : `${TITULOS[v]} | Claqueta`;
  scrollTo(0, 0); ENTRAR[v]?.();
}
addEventListener('hashchange', navegar);

function pintarInicio() {
  const a = ajustesIA(), n = Object.keys(PROVEEDORES).filter((p) => a.claves[p]); $('#estadoIA').textContent = n.length ? PROVEEDORES[n.includes(a.primera) ? a.primera : n[0]].nombre : 'Agrega tu IA';
  const v = $('.puerta video'); matchMedia('(prefers-reduced-motion: reduce)').matches ? v.pause() : v.play().catch(() => {});
}

// ── Ajustes ─────────────────────────────────────────────────────────────
function pintarAjustes() {
  const a = ajustesIA();
  $('#proveedores').replaceChildren(...Object.entries(PROVEEDORES).map(([id, P]) => {
    const nota = crear('p', { className: 'nota' }), estado = crear('small', { textContent: a.claves[id] ? 'Clave guardada' : id === 'gemini' ? `Recomendada. ${P.costo}` : P.costo });
    nota.setAttribute('role', 'status');
    const clave = crear('input', { type: 'password', value: a.claves[id] || '', placeholder: P.ejemplo, autocomplete: 'off', spellcheck: false }), modelo = crear('input', { value: a.modelos[id] || '', placeholder: P.modelo || 'Automático', autocapitalize: 'off', spellcheck: false });
    return crear('details', { open: id === 'gemini' && !a.claves.gemini }, crear('summary', {}, crear('span', {}, P.nombre, estado)),
      crear('a', { className: 'btn claro ancho', style: 'display:block', href: P.enlace, target: '_blank', rel: 'noopener noreferrer', textContent: id === 'gemini' ? 'Crear mi clave gratis' : 'Conseguir una clave' }),
      crear('label', {}, 'Pega tu clave', clave), P.aviso && crear('p', { className: 'nota', textContent: P.aviso }),
      crear('details', {}, crear('summary', { textContent: 'Cambiar modelo' }), crear('label', {}, 'Modelo', modelo)),
      boton('Guardar y probar', async (e) => {
        const b = e.currentTarget, x = ajustesIA(); x.claves[id] = clave.value.trim(); x.modelos[id] = modelo.value.trim(); guardarIA(x); estado.textContent = x.claves[id] ? 'Clave guardada' : P.costo;
        nota.className = 'nota'; if (!x.claves[id]) { nota.textContent = 'Clave borrada.'; return; }
        b.disabled = true; nota.textContent = 'Probando…'; try { await preguntar('Responde solo la palabra: listo', { solo: id }); nota.className = 'bien'; nota.textContent = `${P.nombre} funciona.`; } catch (z) { nota.className = 'mal'; nota.textContent = z.message; } b.disabled = false;
      }, 'btn ancho'), nota);
  }));
  $('#primera').replaceChildren(...Object.entries(PROVEEDORES).map(([id, P]) => crear('option', { value: id, textContent: P.nombre, selected: id === a.primera })));
  $('#primera').onchange = (e) => guardarIA({ ...ajustesIA(), primera: e.target.value });
  const cb = clavesBancos();
  $('#bancos').replaceChildren(...Object.entries(BANCOS).map(([id, B]) => {
    const nota = crear('p', { className: 'nota' }), estado = crear('small', { textContent: cb[id] ? 'Clave guardada' : B.costo }), clave = crear('input', { type: 'password', value: cb[id] || '', autocomplete: 'off', spellcheck: false }); nota.setAttribute('role', 'status');
    return crear('details', {}, crear('summary', {}, crear('span', {}, B.nombre, estado)),
      crear('p', { className: 'nota', textContent: id === 'pexels' ? 'Crea tu cuenta, abre «Your API Key», escribe para qué la usarás y copia la clave.' : 'Crea tu cuenta y vuelve a abrir ese enlace: tu clave aparece junto a «key (required)».' }),
      crear('a', { className: 'btn claro ancho', style: 'display:block', href: B.enlace, target: '_blank', rel: 'noopener noreferrer', textContent: 'Conseguir mi clave gratis' }), crear('label', {}, 'Pega tu clave', clave),
      boton('Guardar y probar', async (e) => { const b = e.currentTarget, k = clave.value.trim(); guardarBancos({ ...clavesBancos(), [id]: k }); estado.textContent = k ? 'Clave guardada' : B.costo; nota.className = 'nota'; if (!k) { nota.textContent = 'Clave borrada.'; return; } b.disabled = true; nota.textContent = 'Probando…'; try { await probarBanco(id, k); nota.className = 'bien'; nota.textContent = `${B.nombre} funciona.`; } catch (z) { nota.className = 'mal'; nota.textContent = z.message; } b.disabled = false; }, 'btn ancho'), nota);
  }));
  $('#invitacion').replaceChildren(crear('p', { className: 'nota', textContent: puedeGrabar() ? 'Ya puedes promocionar sistemas.' : 'Para promocionar sistemas necesitas el enlace de invitación de quien te compartió Claqueta. Los guiones y las ideas funcionan sin invitación.' }));
  if (!puedeGrabar()) { const enlace = crear('input', { type: 'url', autocomplete: 'off', placeholder: 'https://…#invitacion=…' }); $('#invitacion').append(crear('label', { style: 'margin-top:16px' }, 'Pega tu enlace de invitación', enlace), boton('Activar invitación', () => { const m = enlace.value.match(/invitacion=([\w-]+)/); m ? (location.hash = `invitacion=${m[1]}`) : avisar('Ese enlace no es una invitación de Claqueta.'); }, 'btn claro ancho')); }
}

// ── Mis videos ──────────────────────────────────────────────────────────
const fecha = (d) => d.toLocaleString('es-VE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
function filaVideo({ nombre, detalle, ver, editar, borrar }) {
  const nota = crear('p', { className: 'nota' }), hueco = crear('div'), error = (x) => { nota.className = 'mal'; nota.textContent = x.message; };
  const d = crear('details', { ontoggle: async () => { if (!d.open || !ver || hueco.firstChild) return; nota.textContent = 'Abriendo…'; try { hueco.replaceChildren(fichaVideo(await ver(), nombre)); nota.textContent = ''; } catch (x) { error(x); } } },
    crear('summary', {}, crear('span', {}, nombre, crear('small', { textContent: detalle }))), nota, hueco,
    editar && boton('Editar y repetir', () => editar().catch(error), 'btn claro ancho'),
    boton('Borrar', async (e) => { const b = e.currentTarget; if (!b.dataset.si) { b.dataset.si = 1; b.textContent = 'Sí, borrar para siempre'; return; } try { await borrar(); d.remove(); } catch (x) { error(x); } }, 'enlace'));
  return d;
}
async function pintarVideos() {
  const caja = $('#videos'); caja.replaceChildren(crear('p', { className: 'nota', textContent: 'Buscando…' }));
  const locales = (await almacen.todos('videos').catch(() => [])).map((v) => ({ en: v.id, f: filaVideo({ nombre: v.nombre, detalle: `${fecha(new Date(v.id))}, ${v.proyecto?.tipo === 'guion' ? 'guion' : 'animación'} de ${v.dur} s, guardado en este equipo`, ver: async () => v.blob, editar: v.proyecto && (async () => { const g = v.proyecto.tipo === 'guion'; await (g ? guion.reabrirGuion : idea.reabrirIdea)(v.proyecto); location.hash = g ? 'guion' : 'idea'; }), borrar: () => almacen.borrar('videos', v.id) }) }));
  let nube = [], problema = null;
  if (puedeGrabar()) try {
    nube = await Promise.all((await servidor.listar()).slice(0, 15).map(async (id) => {
      const [e, p] = await Promise.all([servidor.estado(id).catch(() => null), servidor.proyecto(id).catch(() => ({}))]), m = id.match(/(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)$/), en = new Date(m[1], m[2] - 1, m[3], m[4], m[5], m[6]);
      return { en: +en, f: filaVideo({ nombre: p.nombre || 'Sin nombre', detalle: `${fecha(en)}, ${e?.listo ? `sistema, ${e.segundos} s` : e?.error ? 'no se completó' : `${e?.paso || 'en espera'}`}`, ver: e?.listo ? () => servidor.video(id) : null, editar: p.nombre && (async () => { await promo.reabrirSistema(id, p); location.hash = 'sistema'; }), borrar: () => servidor.borrar(id) }) };
    }));
  } catch (e) { problema = crear('p', { className: 'mal', textContent: e.message }); }
  const l = [...locales, ...nube].sort((a, b) => b.en - a.en).map((x) => x.f);
  caja.replaceChildren(...(l.length ? l : [crear('p', { className: 'nota', textContent: 'Aquí aparecerán los videos que crees.' })]), problema || '');
}

// ── Invitados (solo el dueño, en #admin) ────────────────────────────────
async function pintarAdmin(clave) {
  const caja = $('#admin'), k = typeof clave === 'string' ? clave : memoria.leer('dueno');
  const token = claveDueno(), campo = crear('input', { type: 'password', autocomplete: 'off', placeholder: 'github_pat_…' });
  const antigua = crear('details', { open: !k }, crear('summary', { textContent: 'Usar solo yo, sin servidor' }), token
    ? [crear('p', { className: 'bien', textContent: 'Este equipo ya puede promocionar sistemas con tu clave de GitHub.' }), boton('Copiar clave de GitHub', () => navigator.clipboard.writeText(token).then(() => avisar('Clave copiada'), () => avisar('No se pudo copiar'))), boton('Borrarla de este equipo', () => { ponerClaveDueno(null); pintarAdmin(); }, 'enlace')]
    : [crear('p', { className: 'nota', textContent: 'Pega tu clave de GitHub con permiso «Contents: Read and write» en claqueta-videos. Se guarda solo en este equipo.' }), crear('label', {}, 'Clave de GitHub', campo), boton('Guardar', async () => { ponerClaveDueno(campo.value.trim()); if (acceso()) { avisar('Guardada'); return pintarAdmin(); } try { await servidor.listar(); avisar('Listo, ya puedes promocionar sistemas'); } catch (e) { ponerClaveDueno(null); avisar(e.message); } pintarAdmin(); }, 'btn ancho')]);
  const pedir = (m) => { const c = crear('input', { type: 'password', autocomplete: 'off' }); caja.replaceChildren(crear('h2', { textContent: 'Invitados' }), crear('p', { className: 'nota', textContent: 'Para invitar a otras personas primero hay que crear el servidor de Cloudflare. Entra con la contraseña CLAVE_DUENO que pusiste allí.' }), crear('label', {}, 'Contraseña del dueño', c), boton('Entrar', () => pintarAdmin(c.value.trim()), 'btn ancho'), m ? crear('p', { className: 'mal', textContent: m }) : '', antigua); };
  if (!k) return pedir();
  const adm = administrar(k); let lista; try { lista = await adm.personas(); } catch (e) { if (e.estado === 401 || e.estado === 403) memoria.guardar('dueno', null); return pedir(e.estado === 401 || e.estado === 403 ? 'Esa contraseña no es correcta.' : e.message); }
  memoria.guardar('dueno', k); if (!acceso()) ponerAcceso(k);
  const nombre = crear('input', { maxLength: 40, placeholder: 'Pedro' }), nuevo = crear('div', { className: 'grupo' });
  caja.replaceChildren(crear('h2', { textContent: 'Invitados' }), crear('label', {}, 'Nombre de la persona', nombre),
    boton('Crear invitación', async () => { try { const p = await adm.agregar(nombre.value), u = `${location.origin}${location.pathname}#invitacion=${p.codigo}`; await pintarAdmin(); const t = `${p.nombre}, este es tu acceso a Claqueta: ${u}`; $('#nuevo').replaceChildren(crear('p', { className: 'bien', textContent: `Enlace de ${p.nombre}. Cópialo ahora: no se vuelve a mostrar.` }), crear('p', { className: 'prompt', textContent: u, style: 'overflow-wrap:anywhere' }), boton('Copiar enlace', () => navigator.clipboard.writeText(u).then(() => avisar('Enlace copiado'))), navigator.share && boton('Compartir', () => navigator.share({ text: t }).catch(() => {})) || ''); } catch (e) { avisar(e.message); } }, 'btn ancho'),
    Object.assign(nuevo, { id: 'nuevo' }), crear('div', { className: 'lista' }, lista.map((p) => crear('details', {}, crear('summary', {}, crear('span', {}, p.nombre, crear('small', { textContent: `${p.hoy} ${p.hoy === 1 ? 'video' : 'videos'} hoy` }))), boton('Quitar acceso', async (e) => { const b = e.currentTarget; if (!b.dataset.si) { b.dataset.si = 1; b.textContent = 'Sí, quitarle el acceso'; return; } try { await adm.quitar(p.id); pintarAdmin(); } catch (x) { avisar(x.message); } }, 'enlace')))), antigua);
}

navegar();
revisarApk();
