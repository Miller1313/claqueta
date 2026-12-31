export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const crear = (tag, props = {}, ...hijos) => { const e = Object.assign(document.createElement(tag), props); e.append(...hijos.flat().filter((x) => x != null && x !== false)); return e; };
export const memoria = { leer(k) { try { return JSON.parse(localStorage.getItem('claqueta.' + k)); } catch { return null; } }, guardar(k, v) { try { v == null ? localStorage.removeItem('claqueta.' + k) : localStorage.setItem('claqueta.' + k, JSON.stringify(v)); } catch { /* sin espacio o modo privado */ } } };
export const boton = (texto, onclick, className = 'btn claro') => crear('button', { type: 'button', className, textContent: texto, onclick });
export const nombreArchivo = (s) => (s || 'video').normalize('NFD').replace(/[^\w -]/g, '').trim().replace(/ +/g, '-') || 'video';

/** Grupo de opciones tipo botón. ops: [[valor, texto], ...] */
export function opciones(caja, ops, leer, elegir) {
  const pintar = () => [...caja.children].forEach((b, i) => { const si = ops[i][0] === leer(); b.setAttribute('aria-checked', si); b.tabIndex = si ? 0 : -1; });
  caja.setAttribute('role', 'radiogroup');
  caja.replaceChildren(...ops.map(([v, t]) => { const b = crear('button', { type: 'button', textContent: t, onclick: () => { elegir(v); pintar(); } }); b.setAttribute('role', 'radio'); return b; }));
  caja.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const b = [...caja.children], n = b[(b.indexOf(document.activeElement) + d + b.length) % b.length]; n.focus(); n.click(); };
  pintar(); return pintar;
}

export const reloj = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Prepara la música en segundo plano para que la pantalla no se congele. */
let obrero, turno = 0;
export function enTaller(que, datos, comoWav) {
  obrero ||= new Worker(new URL('video/obrero.js', import.meta.url), { type: 'module' }); const n = ++turno;
  return new Promise((ok, mal) => { const oye = ({ data }) => { if (data.n !== n) return; fin(); data.error ? mal(new Error(data.error)) : ok(data.r); }, falla = () => { fin(); obrero = null; mal(new Error('No se pudo preparar la música.')); }, fin = () => { obrero?.removeEventListener('message', oye); obrero?.removeEventListener('error', falla); }; obrero.addEventListener('message', oye); obrero.addEventListener('error', falla); obrero.postMessage({ n, que, datos, comoWav }); });
}

let tAviso;
export function avisar(t) { const a = $('#aviso'); a.textContent = t; a.classList.add('ver'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('ver'), 3200); }

/** Video terminado con sus botones. */
export function fichaVideo(blob, nombre) {
  const url = URL.createObjectURL(blob), archivo = new File([blob], nombreArchivo(nombre) + '.mp4', { type: 'video/mp4' });
  if (window.ClaquetaApp) {
    const guardar = (compartir, listo) => async (e) => { const b = e.currentTarget, t = b.textContent; b.disabled = true; b.textContent = 'Guardando…'; try { await (await import('./apk.js')).guardarEnTelefono(archivo, compartir); avisar(listo); } catch (x) { avisar(x.message); } b.disabled = false; b.textContent = t; };
    return crear('div', { className: 'ficha' }, crear('video', { src: url, controls: true, playsInline: true }), boton('Compartir', guardar(true, 'También quedó en Películas/Claqueta'), 'btn'), boton('Guardar en el teléfono', guardar(false, 'Guardado en Películas/Claqueta')));
  }
  return crear('div', { className: 'ficha' }, crear('video', { src: url, controls: true, playsInline: true }),
    navigator.canShare?.({ files: [archivo] }) && boton('Compartir', () => navigator.share({ files: [archivo] }).catch(() => {}), 'btn'),
    boton('Descargar', () => crear('a', { href: url, download: archivo.name }).click(), navigator.canShare ? 'btn claro' : 'btn'));
}

// ── Guardado en el teléfono: borrador, piezas y videos ──────────────────
let bd;
const abrir = () => (bd ||= new Promise((ok, mal) => { const r = indexedDB.open('claqueta', 1); r.onupgradeneeded = () => { r.result.createObjectStore('varios'); r.result.createObjectStore('piezas', { keyPath: 'id', autoIncrement: true }); r.result.createObjectStore('videos', { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => { bd = null; mal(new Error('Este navegador no deja guardar archivos. Si estás en modo incógnito, usa una ventana normal.')); }; }));
const tx = async (caja, modo, f) => { const d = await abrir(); return new Promise((ok, mal) => { const t = d.transaction(caja, modo), r = f(t.objectStore(caja)); t.oncomplete = () => ok(r.result); t.onabort = t.onerror = () => mal(new Error(t.error?.name === 'QuotaExceededError' ? 'No queda espacio en el teléfono. Borra videos viejos en «Mis videos».' : 'No se pudo guardar en este teléfono.')); }); };
export const almacen = {
  leer: (c, k) => tx(c, 'readonly', (s) => s.get(k)), todos: (c) => tx(c, 'readonly', (s) => s.getAll()),
  poner: (c, v, k) => tx(c, 'readwrite', (s) => (k == null ? s.put(v) : s.put(v, k))), borrar: (c, k) => tx(c, 'readwrite', (s) => s.delete(k)),
};
