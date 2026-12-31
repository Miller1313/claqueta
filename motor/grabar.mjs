// Motor de Claqueta: abre el sistema en Chrome, lo graba escena por escena y arma el MP4.
// Uso: node motor/grabar.mjs <carpeta del trabajo>   (contiene proyecto.json y entrada.zip o capturas/)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { unzipSync } from 'fflate';
import { medidas, planificar, MAX_ESCENAS } from '../video/plan.js';
import { generar, wav } from '../video/musica.js';
import { guardar } from './github.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.resolve(process.argv[2] || '.');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'claqueta-'));
const FPS = 30;
const avisos = [];
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

let ultimo = {};
async function estado(paso, avance, extra = {}, archivos = {}) {
  ultimo = { paso, avance, avisos, ...extra };
  console.log(`[${avance}%] ${paso}`);
  await guardar(DIR, { 'estado.json': Buffer.from(JSON.stringify(ultimo)), ...archivos });
}

// ── Archivos del sistema ────────────────────────────────────────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary', '.webmanifest': 'application/manifest+json' };

function servir(raiz, spa) {
  raiz = path.resolve(raiz);
  return new Promise((ok) => {
    const s = http.createServer((q, r) => {
      let ruta;
      try { ruta = path.resolve(raiz, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); } catch { ruta = ''; }
      if (ruta !== raiz && !ruta.startsWith(raiz + path.sep)) { r.writeHead(403).end(); return; }
      if (fs.existsSync(ruta) && fs.statSync(ruta).isDirectory()) ruta = path.join(ruta, 'index.html');
      if (!fs.existsSync(ruta) && spa && !path.extname(ruta)) ruta = path.join(raiz, spa);
      if (!fs.existsSync(ruta)) { r.writeHead(404).end('No existe'); return; }
      r.writeHead(200, { 'Content-Type': MIME[path.extname(ruta).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(ruta).pipe(r);
    }).listen(0, '127.0.0.1', () => ok({ url: `http://localhost:${s.address().port}/`, cerrar: () => s.close() }));
  });
}

function descomprimir(zip, destino) {
  for (const [n, datos] of Object.entries(unzipSync(fs.readFileSync(zip)))) {
    const r = path.resolve(destino, n);
    if (n.endsWith('/') || !r.startsWith(path.resolve(destino) + path.sep)) continue;
    fs.mkdirSync(path.dirname(r), { recursive: true }); fs.writeFileSync(r, datos);
  }
}

/** Si el código es de React, Vite o similar, lo compila antes de abrirlo. */
function compilar(sitio, inicio) {
  const base = path.join(sitio, path.dirname(inicio)), pj = path.join(base, 'package.json');
  if (!fs.existsSync(pj)) return null;
  const html = path.join(sitio, inicio);
  const crudo = !fs.existsSync(html) || /src=["']\/?(\.\/)?src\/[^"']+\.(jsx?|tsx?)["']/.test(fs.readFileSync(html, 'utf8'));
  if (!crudo || !JSON.parse(fs.readFileSync(pj, 'utf8')).scripts?.build) return null;
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/TOKEN|SECRET|^GITHUB|^ACTIONS/.test(k)));
  const casa = path.join(TMP, 'casa');
  if (process.env.GITHUB_ACTIONS) { fs.mkdirSync(casa); fs.chmodSync(TMP, 0o755); spawnSync('sudo', ['chown', '-R', 'nobody', sitio, casa]); }
  for (const args of [['install', '--no-audit', '--no-fund'], ['run', 'build']]) {
    // En GitHub el código ajeno se compila con un usuario sin acceso a las claves del trabajo.
    const r = process.env.GITHUB_ACTIONS ? spawnSync('sudo', ['-u', 'nobody', 'env', '-i', `PATH=${process.env.PATH}`, `HOME=${casa}`, 'npm', ...args], { cwd: base, encoding: 'utf8', timeout: 8 * 60000 }) : spawnSync('npm', args, { cwd: base, env, encoding: 'utf8', timeout: 8 * 60000 });
    if (r.status !== 0) throw new Error(`No se pudo compilar el proyecto (npm ${args[0]}): ${(r.stderr || r.stdout || '').trim().slice(-400)}`);
  }
  for (const d of ['dist', 'build', 'out', 'www']) if (fs.existsSync(path.join(base, d, 'index.html'))) return path.join(base, d);
  throw new Error('El proyecto compiló, pero no encontré la carpeta final (dist, build u out).');
}

// ── Grabación ───────────────────────────────────────────────────────────
async function buscar(page, donde) {
  donde = String(donde || '').trim();
  if (!donde) return null;
  const ops = [];
  if (/^[#.[]|[>=\]]|^[a-z]+[#.[:]/i.test(donde)) ops.push(page.locator(donde));
  const n = { name: donde };
  ops.push(page.getByRole('button', n), page.getByRole('link', n), page.getByRole('tab', n), page.getByRole('menuitem', n), page.getByLabel(donde), page.getByPlaceholder(donde), page.getByText(donde, { exact: true }), page.getByText(donde));
  for (let intento = 0; intento < 6; intento++) {
    for (const o of ops) {
      try { const c = Math.min(6, await o.count()); for (let i = 0; i < c; i++) if (await o.nth(i).isVisible()) return o.nth(i); } catch { /* no es un selector válido */ }
    }
    await dormir(350);
  }
  return null;
}

class Grabadora {
  constructor(page, cdp, M, id) { Object.assign(this, { page, cdp, M, id, t: 0, cuadros: [], toques: [] }); }
  async foto(t = this.t) {
    const { data } = await this.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
    const f = `${this.id}-${String(this.cuadros.length).padStart(3, '0')}.jpg`;
    fs.writeFileSync(path.join(TMP, 'cuadros', f), Buffer.from(data, 'base64'));
    this.cuadros.push({ f: `/cuadros/${f}`, t: +t.toFixed(3) });
  }
  /** Graba en tiempo real lo que pase durante ms (ventanas que abren, animaciones). */
  async vivo(ms) {
    const a = Date.now(), t0 = this.t;
    do { await this.foto(t0 + (Date.now() - a) / 1000); } while (Date.now() - a < ms);
    this.t = t0 + Math.max(ms, Date.now() - a) / 1000;
  }
  async centrar(l) { await l.scrollIntoViewIfNeeded({ timeout: 2500 }).catch(() => {}); await dormir(120); return l.boundingBox(); }
  async tocar(donde) {
    const l = await buscar(this.page, donde); if (!l) return false;
    const c = await this.centrar(l); if (!c) return false;
    const x = Math.min(this.M.vw - 2, Math.max(2, c.x + c.width / 2)), y = Math.min(this.M.vh - 2, Math.max(2, c.y + c.height / 2));
    await this.foto(); this.t += 0.75;
    this.toques.push({ t: this.t, x: x / this.M.vw, y: y / this.M.vh });
    await l.click({ timeout: 2500 }).catch(() => this.page.mouse.click(x, y));
    await this.vivo(700);
    return l;
  }
  async escribir(donde, texto) {
    const l = await this.tocar(donde); if (!l) return false;
    texto = String(texto ?? '');
    const etiqueta = await l.evaluate((e) => e.tagName + ':' + (e.type || '')).catch(() => '');
    if (etiqueta.startsWith('SELECT')) await l.selectOption({ label: texto }).catch(() => l.selectOption(texto).catch(() => {}));
    else if (/:(date|time|month|color|range|datetime-local|week)$/.test(etiqueta)) await l.fill(texto).catch(() => {});
    else {
      await l.fill('').catch(() => {});
      const trozo = Math.max(1, Math.ceil(texto.length / 14));
      for (let i = 0; i < texto.length; i += trozo) { await this.page.keyboard.type(texto.slice(i, i + trozo)); this.t += 0.075; await this.foto(); }
    }
    await this.vivo(350);
    return true;
  }
  async bajar(cuanto) {
    const r = await this.page.evaluate((q) => {
      const todos = [document.scrollingElement, ...document.querySelectorAll('*')].filter((e) => e && e.scrollHeight > e.clientHeight + 60 && e.clientHeight > 200 && (e === document.scrollingElement || /auto|scroll/.test(getComputedStyle(e).overflowY)));
      const e = todos.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
      if (!e) return null;
      window.__cq = e; e.style.scrollBehavior = 'auto';
      const max = e.scrollHeight - e.clientHeight;
      return { de: e.scrollTop, a: Math.max(0, Math.min(max, e.scrollTop + (q || e.clientHeight * 0.8))) };
    }, Number(cuanto) || 0);
    if (!r || Math.abs(r.a - r.de) < 20) return false;
    const n = 30; await this.foto();
    for (let i = 1; i <= n; i++) {
      const x = i / n, k = x * x * (3 - 2 * x);
      await this.page.evaluate((v) => { window.__cq.scrollTop = v; }, r.de + (r.a - r.de) * k);
      this.t += 1.3 / n; await this.foto();
    }
    this.t += 0.3;
    return true;
  }
  async hacer(a, url) {
    if (a.tipo === 'tocar') return this.tocar(a.donde);
    if (a.tipo === 'escribir') return this.escribir(a.donde, a.texto);
    if (a.tipo === 'bajar') return this.bajar(a.texto);
    if (a.tipo === 'esperar') { await this.vivo(Math.min(6, Math.max(0.2, +String(a.texto).replace(',', '.') || 1)) * 1000); return true; }
    if (a.tipo === 'abrir') { await abrir(this.page, new URL(a.donde || a.texto || '', url).href); await this.foto(); this.t += 0.6; return true; }
    return true;
  }
  fin() { return { cuadros: this.cuadros, toques: this.toques, dur: +(this.t + 0.25).toFixed(3) }; }
}

async function abrir(page, url) {
  await page.goto(url, { waitUntil: 'load', timeout: 45000 });
  await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready.then(() => {})).catch(() => {});
  await dormir(500);
}
const nombre = (a) => ({ tocar: `tocar «${a.donde}»`, escribir: `escribir en «${a.donde}»`, bajar: 'bajar la pantalla', abrir: `abrir «${a.donde || a.texto}»`, esperar: 'esperar' })[a.tipo] || a.tipo;

async function grabarSistema(nav, p, M, escenas, url) {
  const ctx = await nav.newContext({ viewport: { width: M.vw, height: M.vh }, deviceScaleFactor: M.escala, isMobile: M.movil, hasTouch: M.movil, locale: 'es-VE', timezoneId: 'America/Caracas', serviceWorkers: 'block', ...(M.movil ? { userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' } : {}) });
  await ctx.addInitScript(() => { const s = document.createElement('style'); s.textContent = '::-webkit-scrollbar{display:none!important}*{caret-color:transparent}'; const f = () => document.documentElement?.append(s); document.documentElement ? f() : addEventListener('DOMContentLoaded', f); });
  if ((p.preparacion || '').trim()) await ctx.addInitScript({ content: `if(!sessionStorage.__claqueta){sessionStorage.__claqueta=1;try{${p.preparacion}\n}catch(e){console.error(e)}}` });
  const page = await ctx.newPage();
  page.on('dialog', (d) => d.accept().catch(() => {}));
  const errores = []; page.on('pageerror', (e) => errores.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  try { await abrir(page, url); } catch (e) { throw new Error(`No se pudo abrir el sistema: ${e.message.split('\n')[0]}`); }

  if (p.previas?.length) {
    const g = new Grabadora(page, cdp, M, 'previa');
    for (const a of p.previas) if (!(await g.hacer(a, url).catch(() => false))) avisos.push(`Pasos previos: no se pudo ${nombre(a)}.`);
    await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {}); await dormir(600);
  }
  const vacia = await page.evaluate(() => !document.body || (document.body.innerText.trim().length < 3 && !document.querySelector('canvas,img,svg,video'))).catch(() => false);
  if (vacia) avisos.push(`La página inicial se ve vacía.${errores[0] ? ` Error del sistema: ${errores[0].slice(0, 160)}` : ''}`);

  const clips = [];
  for (const [i, e] of escenas.entries()) {
    const g = new Grabadora(page, cdp, M, `e${i}`);
    await g.foto(); g.t += 0.5;
    let hechas = 0;
    for (const a of e.acciones || []) {
      const ok = await g.hacer(a, url).catch(() => false);
      if (ok) hechas++; else if (a.tipo !== 'bajar') avisos.push(`Escena ${i + 1}: no se pudo ${nombre(a)}.`);
    }
    if (!hechas) await g.bajar(0).catch(() => {});
    await g.foto(); g.t += 0.4;
    clips.push(g.fin());
    await estado(`Grabando la escena ${i + 1} de ${escenas.length}`, 10 + Math.round((25 * (i + 1)) / escenas.length));
  }
  await ctx.close();
  return clips;
}

// ── Armado ──────────────────────────────────────────────────────────────
const ffmpeg = (args, opciones) => {
  const h = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...args], opciones);
  let err = ''; h.stderr.on('data', (d) => (err += d));
  h.fin = new Promise((ok, mal) => h.on('close', (c) => (c ? mal(new Error('ffmpeg: ' + err.slice(-400))) : ok())));
  h.fin.catch(() => {});
  return h;
};

async function renderizar(nav, base, p, clips, M, plan) {
  const total = Math.round(plan.dur * FPS), n = Math.max(1, Math.min(4, os.cpus().length));
  let hechos = 0, aviso = 0;
  const tramos = await Promise.all(Array.from({ length: n }, async (_, k) => {
    const a = Math.floor((total * k) / n), b = Math.floor((total * (k + 1)) / n), salida = path.join(TMP, `tramo${k}.mp4`);
    const ctx = await nav.newContext({ viewport: { width: M.W, height: M.H } }), page = await ctx.newPage();
    await page.goto(base + 'video/compositor.html'); await page.waitForFunction(() => window.listo);
    await page.evaluate(([x, y]) => window.montar(x, y), [p, clips]);
    const cdp = await ctx.newCDPSession(page);
    const f = ffmpeg(['-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', FPS, '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-threads', '2', salida].map(String), { stdio: ['pipe', 'ignore', 'pipe'] });
    f.stdin.on('error', () => {});
    for (let i = a; i < b; i++) {
      await page.evaluate((t) => window.ir(t), i / FPS);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95 });
      if (!f.stdin.write(Buffer.from(data, 'base64'))) await Promise.race([new Promise((r) => f.stdin.once('drain', r)), f.fin]);
      hechos++;
      const pasos = Math.max(4, Math.round(total / 300)), av = Math.floor((hechos / total) * pasos);
      if (av > aviso && av < pasos) { aviso = av; estado('Armando el video', 38 + Math.round((av * 56) / pasos)).catch(() => {}); }
    }
    f.stdin.end(); await f.fin; await ctx.close();
    return salida;
  }));
  fs.writeFileSync(path.join(TMP, 'lista.txt'), tramos.map((t) => `file '${t}'`).join('\n'));
  fs.writeFileSync(path.join(TMP, 'audio.wav'), wav(generar({ dur: plan.dur, tipo: p.musica, toques: plan.toques, cortes: plan.cortes })));
  const final = path.join(TMP, 'video.mp4');
  await ffmpeg(['-f', 'concat', '-safe', '0', '-i', path.join(TMP, 'lista.txt'), '-i', path.join(TMP, 'audio.wav'), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', final], { stdio: ['ignore', 'ignore', 'pipe'] }).fin;
  return final;
}

async function principal() {
  const p = JSON.parse(fs.readFileSync(path.join(DIR, 'proyecto.json'), 'utf8'));
  fs.mkdirSync(path.join(TMP, 'cuadros'));
  await estado('Abriendo tu sistema', 5);
  const M = medidas(p.formato, p.pantalla);
  const escenas = (p.escenas || []).slice(0, MAX_ESCENAS[+p.duracion] || 5);
  const nav = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--no-sandbox', '--force-color-profile=srgb', '--hide-scrollbars'] });
  let sitio;
  try {
    let clips;
    if (p.origen === 'capturas') {
      clips = escenas.map((e, i) => {
        const f = path.join(DIR, 'capturas', path.basename(e.imagen || ''));
        if (!e.imagen || !fs.existsSync(f)) throw new Error(`Falta la captura de la escena ${i + 1}.`);
        fs.copyFileSync(f, path.join(TMP, 'cuadros', `c${i}`));
        return { cuadros: [{ f: `/cuadros/c${i}`, t: 0 }], toques: [], dur: 3.5, imagen: true };
      });
    } else {
      let url = p.enlace;
      if (p.origen !== 'enlace') {
        const dir = path.join(TMP, 'sitio'); fs.mkdirSync(dir);
        descomprimir(path.join(DIR, 'entrada.zip'), dir);
        const inicio = p.inicio || 'index.html', hecho = compilar(dir, inicio);
        sitio = hecho ? await servir(hecho, 'index.html') : await servir(dir, inicio);
        url = hecho ? sitio.url : sitio.url + inicio.split('/').map(encodeURIComponent).join('/');
      } else if (!/^https?:\/\//.test(url || '')) throw new Error('El enlace debe empezar con https://');
      clips = await grabarSistema(nav, p, M, escenas, url);
    }
    // El compositor lee sus archivos y los cuadros grabados desde un mismo servidor.
    fs.symlinkSync(path.join(RAIZ, 'video'), path.join(TMP, 'video')); fs.symlinkSync(path.join(RAIZ, 'fuentes'), path.join(TMP, 'fuentes'));
    const taller = await servir(TMP), plan = planificar(p, clips);
    await estado('Armando el video', 38);
    const final = await renderizar(nav, taller.url, p, clips, M, plan);
    taller.cerrar();
    const datos = fs.readFileSync(final);
    await estado('Listo', 100, { listo: true, segundos: Math.round(plan.dur), bytes: datos.length }, { 'video.mp4': datos });
  } finally { sitio?.cerrar(); await nav.close().catch(() => {}); }
}

principal().then(() => process.exit(0)).catch(async (e) => {
  console.error(e);
  await estado('Se detuvo', ultimo.avance || 0, { error: String(e.message || e).split('\n')[0].slice(0, 500) }).catch(console.error);
  process.exit(1);
});
