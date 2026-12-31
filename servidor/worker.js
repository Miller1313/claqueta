// Servidor de Claqueta (Cloudflare Workers, plan gratis).
// Guarda la clave de GitHub para que los invitados nunca la vean ni la necesiten.
//
// Secretos (Settings → Variables and Secrets, tipo «Secret»):
//   GITHUB_TOKEN  clave de GitHub con «Contents: Read and write» solo en claqueta-videos
//   CLAVE_DUENO   una contraseña larga que inventas tú, de 16 caracteres o más
const REPO = 'Miller1313/claqueta-videos';
const ORIGEN = 'https://miller1313.github.io';
const LIMITE_DIARIO = 8; // videos por invitado al día

const PERMITIDO = /^(entrada\.zip|proyecto\.json|capturas\/\d{1,2}\.(png|jpe?g|webp|gif))$/;
const LEIBLE = { 'estado.json': 'application/json', 'proyecto.json': 'application/json', 'video.mp4': 'video/mp4' };
const IA = { deepseek: 'https://api.deepseek.com/chat/completions', openai: 'https://api.openai.com/v1/chat/completions' };

class Falla extends Error { constructor(estado, m) { super(m); this.estado = estado; } }
const CORS = { 'Access-Control-Allow-Origin': ORIGEN, 'Access-Control-Allow-Headers': 'X-Acceso, Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Max-Age': '86400', 'Cache-Control': 'no-store', Vary: 'Origin' };
const responder = (d, estado = 200) => new Response(JSON.stringify(d), { status: estado, headers: { ...CORS, 'Content-Type': 'application/json' } });
const huella = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const letras = (n, abc) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => abc[b % abc.length]).join('');

async function github(env, metodo, ruta, cuerpo, acepta = 'application/vnd.github+json') {
  const r = await fetch(`https://api.github.com/repos/${REPO}${ruta}`, { method: metodo, headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: acepta, 'User-Agent': 'claqueta', 'Content-Type': 'application/json' }, body: cuerpo instanceof ReadableStream ? cuerpo : cuerpo && JSON.stringify(cuerpo) });
  if (r.ok) return r;
  console.error('GitHub', r.status, metodo, ruta, (await r.text()).slice(0, 300));
  if (r.status === 404) throw new Falla(404, 'No se encontró ese video.');
  if (r.status === 401 || r.status === 403) throw new Falla(502, 'El servidor perdió el permiso para crear videos. Avisa a quien te compartió Claqueta.');
  throw new Falla(r.status === 422 || r.status === 409 ? 409 : 502, 'No se pudo completar. Inténtalo otra vez en un momento.');
}
const gj = async (...a) => { const r = await github(...a); return r.status === 204 ? null : r.json(); };

// La lista de personas vive en la rama «datos». Solo se guarda la huella de cada código.
let cache = null;
async function personas(env, fresco) {
  if (!fresco && cache && Date.now() - cache.en < 60000) return cache;
  try { const f = await gj(env, 'GET', '/contents/personas.json?ref=datos'); cache = { en: Date.now(), sha: f.sha, d: JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(f.content.replace(/\s/g, '')), (c) => c.charCodeAt(0)))) }; } catch (e) { if (e.estado !== 404) throw e; cache = { en: Date.now(), sha: null, d: { personas: [], uso: {} } }; }
  return cache;
}
async function guardarPersonas(env, cambiar) {
  for (let i = 0; ; i++) {
    const p = await personas(env, true); cambiar(p.d);
    try {
      if (!p.sha) { const t = await gj(env, 'POST', '/git/trees', { tree: [{ path: 'personas.json', mode: '100644', type: 'blob', content: JSON.stringify(p.d) }] }), c = await gj(env, 'POST', '/git/commits', { message: 'Personas', tree: t.sha, parents: [] }); await gj(env, 'POST', '/git/refs', { ref: 'refs/heads/datos', sha: c.sha }); } else await gj(env, 'PUT', '/contents/personas.json', { message: 'Personas', branch: 'datos', sha: p.sha, content: btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(p.d)))) });
      cache = null; return;
    } catch (e) { cache = null; if (i >= 3 || e.estado !== 409) throw e; }
  }
}

async function identificar(env, codigo) {
  if (!codigo || codigo.length > 200) throw new Falla(401, 'Necesitas un enlace de invitación para crear estos videos.');
  if (!env.CLAVE_DUENO || env.CLAVE_DUENO.length < 16 || !env.GITHUB_TOKEN) throw new Falla(503, 'Al servidor le falta configuración: revisa GITHUB_TOKEN y que CLAVE_DUENO tenga 16 caracteres o más.');
  const h = await huella(codigo); if (h === (await huella(env.CLAVE_DUENO))) return { dueno: true, nombre: 'Dueño', prefijo: 'video-' };
  const p = (await personas(env)).d.personas.find((x) => x.huella === h); if (!p) throw new Falla(401, 'Tu invitación ya no es válida. Pide una nueva a quien te compartió Claqueta.');
  return { id: p.id, nombre: p.nombre, prefijo: `video-${p.id}-` };
}
const hoy = () => new Date(Date.now() - 4 * 3600000).toISOString(); // hora de Venezuela
const esMio = (yo, id) => (yo.dueno ? /^video-\d{8}-\d{6}$/ : new RegExp(`^video-${yo.id}-\\d{8}-\\d{6}$`)).test(id);

async function atender(req, env) {
  const url = new URL(req.url), ruta = url.pathname.split('/').filter(Boolean), m = req.method;
  if (!ruta.length) return responder({ claqueta: true, version: 1, listo: !!(env.GITHUB_TOKEN && env.CLAVE_DUENO?.length >= 16) });
  const yo = await identificar(env, req.headers.get('X-Acceso'));

  if (ruta[0] === 'yo') return responder({ nombre: yo.nombre, dueno: !!yo.dueno });

  if (ruta[0] === 'ia' && m === 'POST' && IA[ruta[1]]) { // pasa el pedido con la clave de la persona; no se guarda
    const r = await fetch(IA[ruta[1]], { method: 'POST', headers: { Authorization: req.headers.get('Authorization') || '', 'Content-Type': 'application/json' }, body: req.body });
    return new Response(r.body, { status: r.status, headers: { ...CORS, 'Content-Type': 'application/json' } });
  }

  if (ruta[0] === 'archivos' && m === 'POST') { // va directo a GitHub, sin cargarlo en memoria
    if (+req.headers.get('Content-Length') > 36 * 1024 * 1024) throw new Falla(413, 'El archivo es demasiado grande. El máximo es 25 MB.');
    return responder({ sha: (await gj(env, 'POST', '/git/blobs', req.body)).sha });
  }

  if (ruta[0] === 'videos') {
    if (ruta.length === 1 && m === 'GET') return responder((await gj(env, 'GET', `/git/matching-refs/heads/${yo.prefijo}`)).map((r) => r.ref.replace('refs/heads/', '')).filter((id) => esMio(yo, id)).sort().reverse());
    if (ruta.length === 1 && m === 'POST') {
      const { archivos } = await req.json(), hojas = Object.entries(archivos || {});
      if (!archivos?.['proyecto.json'] || hojas.length > 24 || hojas.some(([n, s]) => !PERMITIDO.test(n) || !/^[0-9a-f]{40}$/.test(s))) throw new Falla(400, 'El pedido no es válido.');
      if (!yo.dueno) { const dia = hoy().slice(0, 10); await guardarPersonas(env, (d) => { if (d.uso?.dia !== dia) d.uso = { dia }; if ((d.uso[yo.id] || 0) >= LIMITE_DIARIO) throw new Falla(429, `Ya creaste ${LIMITE_DIARIO} videos hoy. Mañana puedes seguir.`); d.uso[yo.id] = (d.uso[yo.id] || 0) + 1; }); }
      const base = (await gj(env, 'GET', '/git/ref/heads/main')).object.sha, c0 = await gj(env, 'GET', `/git/commits/${base}`);
      const id = yo.prefijo + hoy().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
      const t = await gj(env, 'POST', '/git/trees', { base_tree: c0.tree.sha, tree: hojas.map(([path, sha]) => ({ path, sha, mode: '100644', type: 'blob' })) });
      const c = await gj(env, 'POST', '/git/commits', { message: `Video ${id}`, tree: t.sha, parents: [base] });
      await gj(env, 'POST', '/git/refs', { ref: `refs/heads/${id}`, sha: c.sha });
      return responder({ id });
    }
    const id = ruta[1]; if (!esMio(yo, id)) throw new Falla(404, 'No se encontró ese video.');
    if (ruta.length === 2 && m === 'DELETE') { await gj(env, 'DELETE', `/git/refs/heads/${id}`); return responder({ ok: true }); }
    if (ruta.length === 3 && m === 'GET') {
      if (ruta[2] === 'archivos') return responder(Object.fromEntries((await gj(env, 'GET', `/git/trees/${id}?recursive=1`)).tree.filter((x) => x.type === 'blob' && PERMITIDO.test(x.path)).map((x) => [x.path, { sha: x.sha }])));
      if (LEIBLE[ruta[2]]) { const r = await github(env, 'GET', `/contents/${ruta[2]}?ref=${id}`, null, 'application/vnd.github.raw+json'); return new Response(r.body, { headers: { ...CORS, 'Content-Type': LEIBLE[ruta[2]] } }); }
    }
  }

  if (ruta[0] === 'personas') {
    if (!yo.dueno) throw new Falla(403, 'Solo el dueño puede ver esto.');
    if (m === 'GET') { const { d } = await personas(env, true), u = d.uso?.dia === hoy().slice(0, 10) ? d.uso : {}; return responder(d.personas.map(({ id, nombre }) => ({ id, nombre, hoy: u[id] || 0 }))); }
    if (m === 'POST') {
      const nombre = String((await req.json()).nombre || '').trim().slice(0, 40); if (!nombre) throw new Falla(400, 'Escribe un nombre.');
      const id = letras(6, 'abcdefghijkmnpqrstuvwxyz'), codigo = letras(28, 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'), h = await huella(codigo);
      await guardarPersonas(env, (d) => { if (d.personas.length >= 50) throw new Falla(400, 'Ya hay 50 personas.'); d.personas.push({ id, nombre, huella: h }); });
      return responder({ id, nombre, codigo });
    }
    if (m === 'DELETE' && ruta[1]) { await guardarPersonas(env, (d) => { d.personas = d.personas.filter((p) => p.id !== ruta[1]); }); return responder({ ok: true }); }
  }
  throw new Falla(404, 'Esa dirección no existe.');
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    try { return await atender(req, env); } catch (e) { if (!(e instanceof Falla)) console.error(e.stack || e); return responder({ error: e instanceof Falla ? e.message : 'El servidor tuvo un problema. Inténtalo otra vez.' }, e.estado || 500); }
  },
};
