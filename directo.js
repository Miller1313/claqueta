// Solo para el equipo del dueño: crea los videos con su propia clave, sin pasar por el servidor.
import { memoria } from './util.js';

const REPO = 'Miller1313/claqueta-videos', PERMITIDO = /^(entrada\.zip|capturas\/.+)$/;
export const claveDueno = () => memoria.leer('conexion')?.token || '';
export const ponerClaveDueno = (t) => memoria.guardar('conexion', t ? { token: t } : null);

async function pedir(m, ruta, cuerpo, acepta = 'application/vnd.github+json') {
  const r = await fetch(`https://api.github.com/repos/${REPO}${ruta}`, { method: m, cache: 'no-store', headers: { Authorization: `Bearer ${claveDueno()}`, Accept: acepta }, body: cuerpo && JSON.stringify(cuerpo) }).catch(() => { throw new Error('No se pudo conectar. Revisa tu internet e inténtalo otra vez.'); });
  if (r.ok) return r;
  throw Object.assign(new Error(r.status === 404 ? 'No se encontró ese video.' : r.status === 401 || r.status === 403 ? 'Tu clave de dueño venció o no tiene permiso. Cámbiala en la pantalla Invitados.' : `No se pudo completar (${r.status}). Inténtalo otra vez.`), { estado: r.status });
}
const json = async (...a) => { const r = await pedir(...a); return r.status === 204 ? null : r.json(); };
const dos = (n) => String(n).padStart(2, '0');

export const directo = {
  async subir(content) { return (await json('POST', '/git/blobs', { content, encoding: 'base64' })).sha; },
  async crear(shas) {
    const f = new Date(), id = `video-${f.getFullYear()}${dos(f.getMonth() + 1)}${dos(f.getDate())}-${dos(f.getHours())}${dos(f.getMinutes())}${dos(f.getSeconds())}`;
    const base = (await json('GET', '/git/ref/heads/main')).object.sha, c0 = await json('GET', `/git/commits/${base}`);
    const t = await json('POST', '/git/trees', { base_tree: c0.tree.sha, tree: Object.entries(shas).map(([path, sha]) => ({ path, sha, mode: '100644', type: 'blob' })) });
    const c = await json('POST', '/git/commits', { message: `Video ${id}`, tree: t.sha, parents: [base] });
    await json('POST', '/git/refs', { ref: `refs/heads/${id}`, sha: c.sha }); return id;
  },
  listar: async () => (await json('GET', '/git/matching-refs/heads/video-')).map((r) => r.ref.replace('refs/heads/', '')).filter((x) => /^video-\d{8}-\d{6}$/.test(x)).sort().reverse(),
  leer: (id, n) => pedir('GET', `/contents/${n}?ref=${id}`, null, 'application/vnd.github.raw+json'),
  archivos: async (id) => Object.fromEntries((await json('GET', `/git/trees/${id}?recursive=1`)).tree.filter((x) => x.type === 'blob' && PERMITIDO.test(x.path)).map((x) => [x.path, { sha: x.sha }])),
  borrar: (id) => json('DELETE', `/git/refs/heads/${id}`),
};
