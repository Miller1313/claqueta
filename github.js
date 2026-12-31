// Trabajos en el repositorio privado: cada video es una rama «video-…».
export class GitHub {
  constructor(repo, token) { this.repo = repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$|\/$/g, ''); this.token = token.trim(); }
  async pedir(metodo, ruta, cuerpo, acepta = 'application/vnd.github+json') {
    const r = await fetch(`https://api.github.com/repos/${this.repo}${ruta}`, { method: metodo, cache: 'no-store', headers: { Authorization: `Bearer ${this.token}`, Accept: acepta }, body: cuerpo && JSON.stringify(cuerpo) }).catch(() => { throw new Error('No hay conexión con GitHub. Revisa tu internet.'); });
    if (r.ok) return r;
    const j = await r.json().catch(() => ({}));
    const e = new Error(r.status === 401 ? 'GitHub rechazó la clave: está mal copiada o venció.' : r.status === 403 ? `La clave no tiene permiso para esto. Revisa que tenga «Contents: Read and write». (${j.message || ''})` : r.status === 404 ? `No encuentro ${this.repo}, o la clave no tiene acceso a ese repositorio.` : `GitHub respondió ${r.status}: ${j.message || ''}`);
    e.estado = r.status; throw e;
  }
  json(m, r, c) { return this.pedir(m, r, c).then((x) => (x.status === 204 ? null : x.json())); }

  async probar() {
    const r = await this.json('GET', '');
    if (!r.permissions?.push) throw new Error('La clave puede leer el repositorio, pero no escribir. Agrega «Contents: Read and write».');
    if (!r.private) return 'Conectado. Ojo: ese repositorio es público, así que cualquiera podría ver el código que subas.';
    return 'Conectado a GitHub.';
  }
  async blob(datos) { return (await this.json('POST', '/git/blobs', { content: await base64(datos), encoding: 'base64' })).sha; }
  /** archivos: { ruta: Uint8Array | {sha} } */
  async crear(id, archivos, avisar) {
    const rama = (await this.json('GET', '')).default_branch;
    const base = (await this.json('GET', `/git/ref/heads/${rama}`)).object.sha;
    const c0 = await this.json('GET', `/git/commits/${base}`);
    const hojas = []; const lista = Object.entries(archivos);
    for (const [i, [n, d]] of lista.entries()) { avisar?.(`Subiendo archivos (${i + 1} de ${lista.length})`); hojas.push({ path: n, mode: '100644', type: 'blob', sha: d.sha || await this.blob(d) }); }
    const t = await this.json('POST', '/git/trees', { base_tree: c0.tree.sha, tree: hojas });
    const c = await this.json('POST', '/git/commits', { message: `Video ${id}`, tree: t.sha, parents: [base] });
    await this.json('POST', '/git/refs', { ref: `refs/heads/${id}`, sha: c.sha });
  }
  async leer(id, archivo) { return this.pedir('GET', `/contents/${archivo}?ref=${id}`, null, 'application/vnd.github.raw+json'); }
  async estado(id) { try { return await (await this.leer(id, 'estado.json')).json(); } catch (e) { if (e.estado === 404) return null; throw e; } }
  async video(id) { return new Blob([await (await this.leer(id, 'video.mp4')).arrayBuffer()], { type: 'video/mp4' }); }
  async hojas(id) { return (await this.json('GET', `/git/trees/${id}?recursive=1`)).tree; }
  async listar() { return (await this.json('GET', '/git/matching-refs/heads/video-')).map((r) => r.ref.replace('refs/heads/', '')).sort().reverse(); }
  borrar(id) { return this.json('DELETE', `/git/refs/heads/${id}`); }
}

const base64 = (d) => new Promise((ok, mal) => { const l = new FileReader(); l.onload = () => ok(l.result.split(',')[1] || ''); l.onerror = () => mal(new Error('No se pudo leer un archivo.')); l.readAsDataURL(new Blob([d])); });
