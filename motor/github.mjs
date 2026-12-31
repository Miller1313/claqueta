// Guarda archivos en la rama del trabajo. Fuera de GitHub Actions los escribe en la carpeta.
import fs from 'node:fs';
import path from 'node:path';

const { GH_TOKEN, GITHUB_REPOSITORY: REPO, GITHUB_REF_NAME: RAMA } = process.env;

async function api(metodo, ruta, cuerpo) {
  for (let i = 0; ; i++) {
    const r = await fetch(`https://api.github.com/repos/${REPO}/git/${ruta}`, { method: metodo, headers: { Authorization: `Bearer ${GH_TOKEN}`, Accept: 'application/vnd.github+json' }, body: cuerpo && JSON.stringify(cuerpo) }).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));
    if (r.ok) return r.json();
    if (i >= 3 || (r.status >= 400 && r.status < 500 && r.status !== 409 && r.status !== 429)) throw new Error(`GitHub ${r.status}: ${(await r.text()).slice(0, 200)}`);
    await new Promise((s) => setTimeout(s, 1500 * (i + 1)));
  }
}

let cola = Promise.resolve();
export function guardar(dir, archivos) {
  const tarea = async () => {
    if (!GH_TOKEN || !REPO) { for (const [n, d] of Object.entries(archivos)) fs.writeFileSync(path.join(dir, n), d); return; }
    const ref = await api('GET', `ref/heads/${RAMA}`), padre = ref.object.sha;
    const { tree } = await api('GET', `commits/${padre}`);
    const hojas = [];
    for (const [n, d] of Object.entries(archivos)) hojas.push({ path: n, mode: '100644', type: 'blob', sha: (await api('POST', 'blobs', { content: d.toString('base64'), encoding: 'base64' })).sha });
    const t = await api('POST', 'trees', { base_tree: tree.sha, tree: hojas });
    const c = await api('POST', 'commits', { message: 'Avance del video', tree: t.sha, parents: [padre] });
    await api('PATCH', `refs/heads/${RAMA}`, { sha: c.sha });
  };
  const r = cola.then(tarea); cola = r.catch(() => {});
  return r;
}
