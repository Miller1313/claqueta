// Lo que cambia cuando Claqueta corre dentro de la app de Android.
import { $, crear, boton, avisar } from './util.js';
const app = window.ClaquetaApp; // lo pone la app; en el navegador no existe

/** Guarda un archivo en el teléfono (Películas/Claqueta) y, si se pide, abre el menú de compartir. */
export async function guardarEnTelefono(archivo, compartir) {
  const n = app.abrir(archivo.name, archivo.type); if (!n) throw new Error('No se pudo guardar. Revisa el espacio y los permisos de la app.');
  const paso = 768 * 1024; for (let i = 0; i < archivo.size; i += paso) {
    const b64 = await new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => mal(new Error('No se pudo leer el video.')); r.readAsDataURL(archivo.slice(i, i + paso)); });
    if (!app.trozo(b64)) throw new Error('No queda espacio en el teléfono.');
  }
  if (!app.cerrar(!!compartir)) throw new Error('No se pudo guardar el video.');
}

/** En la app: avisa si hay versión nueva. En un Android con navegador: ofrece descargarla. */
export async function revisarApk() {
  const caja = $('#apk'); if (!app && !/Android/i.test(navigator.userAgent)) return;
  const v = await fetch('app/version.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null); if (!v) return;
  if (!app) { caja.replaceChildren(crear('a', { href: 'app/Claqueta.apk', download: 'Claqueta.apk' }, 'Descargar la app para Android ', crear('span', { textContent: `Versión ${v.nombre}` }))); return; }
  if (app.version() >= v.version) return;
  const b = boton('Actualizar', () => { b.disabled = true; b.textContent = 'Descargando…'; app.actualizar(); }, 'btn'); window.claquetaActualizacion = (t) => { b.disabled = false; b.textContent = 'Actualizar'; if (t) avisar(t); };
  caja.replaceChildren(crear('div', { className: 'novedad' }, crear('p', {}, crear('strong', { textContent: 'Nueva versión disponible' }), crear('br'), v.novedades || `Versión ${v.nombre}`), b));
}
