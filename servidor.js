// Habla con el servidor de Claqueta, que graba los sistemas. La persona solo necesita su enlace de invitación.
import { memoria } from './util.js';
import { SERVIDOR } from './config.js';

export const acceso = () => memoria.leer('acceso') || '';
export const ponerAcceso = (c) => memoria.guardar('acceso', c || null);

async function pedir(metodo, ruta, cuerpo, codigo = acceso()) {
  const r = await fetch(SERVIDOR + ruta, { method: metodo, cache: 'no-store', headers: { 'X-Acceso': codigo, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo && (typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)) }).catch(() => { throw new Error('No se pudo conectar con el servidor. Revisa tu internet e inténtalo otra vez.'); });
  if (r.ok) return r;
  const j = await r.json().catch(() => ({}));
  throw Object.assign(new Error(j.error || `El servidor respondió ${r.status}.`), { estado: r.status });
}
const json = (...a) => pedir(...a).then((r) => r.json());
const base64 = (d) => new Promise((ok, mal) => { const l = new FileReader(); l.onload = () => ok(l.result.split(',')[1] || ''); l.onerror = () => mal(new Error('No se pudo leer un archivo.')); l.readAsDataURL(new Blob([d])); });

export const servidor = {
  yo: (codigo) => json('GET', '/yo', null, codigo),
  /** archivos: { ruta: Uint8Array | {sha} } */
  async crear(archivos, avisar) {
    const shas = {}, l = Object.entries(archivos);
    for (const [i, [n, d]] of l.entries()) { avisar?.(`Subiendo archivos (${i + 1} de ${l.length})`); shas[n] = d.sha || (await json('POST', '/archivos', JSON.stringify({ content: await base64(d), encoding: 'base64' }))).sha; }
    return (await json('POST', '/videos', { archivos: shas })).id;
  },
  listar: () => json('GET', '/videos'),
  async estado(id) { try { return await json('GET', `/videos/${id}/estado.json`); } catch (e) { if (e.estado === 404) return null; throw e; } },
  proyecto: (id) => json('GET', `/videos/${id}/proyecto.json`),
  async video(id) { return new Blob([await (await pedir('GET', `/videos/${id}/video.mp4`)).arrayBuffer()], { type: 'video/mp4' }); },
  archivos: (id) => json('GET', `/videos/${id}/archivos`),
  borrar: (id) => json('DELETE', `/videos/${id}`),
};
export const administrar = (clave) => ({ personas: () => json('GET', '/personas', null, clave), agregar: (nombre) => json('POST', '/personas', { nombre }, clave), quitar: (id) => json('DELETE', `/personas/${id}`, null, clave) });
export function relevo(id, op) { if (!acceso()) return Promise.reject(new Error('sin acceso')); return fetch(`${SERVIDOR}/ia/${id}`, { ...op, headers: { ...op.headers, 'X-Acceso': acceso() } }); }
