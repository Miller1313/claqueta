// Guion → frases y palabras con su segundo exacto. Sin internet: solo cálculo.
export const plano = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
export const MAX_SEGUNDOS = 200;

/** Quita lo que no se lee en voz alta: títulos con #, negritas, [acotaciones], «Narrador:» y marcas de tiempo. */
export function limpiar(guion) {
  return String(guion).replace(/\r/g, '').replace(/\[[^\]]*\]/g, ' ').split('\n').map((l) => l
    .replace(/^\s*#{1,6}\s.*$/, '').replace(/^\s*(?:[-*•]\s+|>\s*)/, '').replace(/[*_`]{1,3}/g, '')
    .replace(/^\s*\(.*\)\s*$/, '').replace(/\(?\b\d{1,2}:\d{2}\s*[-–—a]+\s*\d{1,2}:\d{2}\)?:?/g, ' ')
    .replace(/^\s*(?:narrador(?:a)?|voz en off|voz|locutor(?:a)?|narraci[oó]n)\s*(?:\([^)]*\))?\s*:\s*/i, '')
    .replace(/^\s*(?:escena|toma|intro(?:ducci[oó]n)?|gancho|desarrollo|cierre|conclusi[oó]n)\s*\d*\s*(?:[:\-–—].{0,60})?$/i, '')
    .replace(/\s+/g, ' ').trim()).filter((l) => /[\p{L}\d]/u.test(l)).join('\n');
}

const silabas = (w) => { const p = plano(w), d = (p.match(/\d/g) || []).length; return Math.max(1, (p.replace(/\d/g, '').match(/[aeiouy]+/g) || []).length + d * 2.4); };

/** frases: [{desde, hasta, texto}] y palabras: [{w, n, f, s, pausa}] (pausa 2: punto, 1: coma). */
export function separar(texto) {
  const palabras = [], frases = [];
  for (const linea of texto.split('\n')) {
    let desde = palabras.length;
    const cerrar = () => { if (palabras.length > desde) { palabras.at(-1).pausa = 2; frases.push({ desde, hasta: palabras.length - 1, texto: palabras.slice(desde).map((p) => p.w).join(' ') }); desde = palabras.length; } };
    for (const w of linea.split(' ').filter(Boolean)) {
      if (!plano(w)) { const u = palabras.at(-1); if (u) { u.pausa = Math.max(u.pausa, 1); if (!/^[-–—]$/.test(w)) u.w += w; } continue; }
      palabras.push({ w, n: plano(w), f: frases.length, s: silabas(w), pausa: /[,;:)]["»”]?$/.test(w) ? 1 : 0 });
      const largo = palabras.length - desde;
      if (/[.!?…]["»”)]?$/.test(w) && !/^(?:Sr|Sra|Dr|Dra|St|Ud|EE|aprox|etc)\.$/i.test(w) || (largo >= 22 && palabras.at(-1).pausa)) cerrar();
    }
    cerrar();
  }
  return { frases, palabras };
}

const PAUSA = [0, 0.2, 0.45];
/** Sin audio: tiempos aproximados a ritmo de narrador. Devuelve los segundos que dura. */
export function estimar(palabras) {
  let t = 0.3; for (const p of palabras) { p.t0 = t; t += 0.07 + p.s * 0.145; p.t1 = t; t += PAUSA[p.pausa]; }
  return +(t + 0.6).toFixed(2);
}

function parecido(a, b) {
  if (a === b) return 1; const n = a.length, m = b.length; if (!n || !m || Math.abs(n - m) > 4) return 0;
  let f = Array.from({ length: m + 1 }, (_, i) => i);
  for (let i = 1; i <= n; i++) { const g = [i]; for (let j = 1; j <= m; j++) g[j] = Math.min(f[j] + 1, g[j - 1] + 1, f[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); f = g; }
  return 1 - f[m] / Math.max(n, m);
}

/** Reparte un tramo sin anclas entre a y b según lo larga que es cada palabra. */
function repartir(palabras, i0, i1, a, b) {
  let total = 0; for (let i = i0; i <= i1; i++) total += palabras[i].s + (i < i1 ? palabras[i].pausa * 1.2 : 0); let t = a; const k = Math.max(0.02 * (i1 - i0 + 1), b - a) / total;
  for (let i = i0; i <= i1; i++) { const p = palabras[i]; p.t0 = t; t += p.s * k; p.t1 = t; if (i < i1) t += p.pausa * 1.2 * k; }
}

/** oidas: [{texto, t0, t1}] lo que reconoció el oído. Devuelve qué parte del guion coincidió (0..1). */
export function alinear(palabras, oidas, dur) {
  const o = oidas.map((x) => ({ ...x, n: plano(x.texto) })).filter((x) => x.n && Number.isFinite(x.t0)), n = palabras.length, m = o.length; if (!m) return 0;
  const H = 0.35, F = Array.from({ length: n + 1 }, () => new Float32Array(m + 1)), de = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    if (!i && !j) continue; let v = -1e9, d = 0;
    if (i && F[i - 1][j] - H > v) { v = F[i - 1][j] - H; d = 1; } if (j && F[i][j - 1] - H > v) { v = F[i][j - 1] - H; d = 2; }
    if (i && j) { const q = parecido(palabras[i - 1].n, o[j - 1].n); if (q >= 0.55 && F[i - 1][j - 1] + q > v) { v = F[i - 1][j - 1] + q; d = 3; } }
    F[i][j] = v; de[i][j] = d;
  }
  const ancla = new Array(n).fill(null); let i = n, j = m, bien = 0;
  while (i || j) { const d = de[i][j]; if (d === 3) { ancla[i - 1] = o[j - 1]; bien++; i--; j--; } else if (d === 1) i--; else j--; }
  let ult = -1; for (const a of ancla.keys()) if (ancla[a]) { if (ancla[a].t0 < ult) ancla[a] = null; else ult = ancla[a].t0; }
  const primero = o[0].t0, fin = Math.min(dur, o.at(-1).t1 || dur);
  for (let a = 0; a < n; a++) {
    if (ancla[a]) { const p = palabras[a]; p.t0 = ancla[a].t0; p.t1 = Math.max(p.t0 + 0.05, Math.min(ancla[a].t1 || p.t0 + 0.4, p.t0 + 1.2)); continue; }
    let b = a; while (b + 1 < n && !ancla[b + 1]) b++;
    const ini = a ? palabras[a - 1].t1 : Math.min(primero, b + 1 < n ? ancla[b + 1].t0 : primero), hasta = b + 1 < n ? ancla[b + 1].t0 : Math.max(fin, ini + 0.1); repartir(palabras, a, b, ini, hasta); a = b;
  }
  for (let a = 1; a < n; a++) { const p = palabras[a], q = palabras[a - 1]; if (p.t0 < q.t0 + 0.03) p.t0 = q.t0 + 0.03; if (q.t1 > p.t0) q.t1 = p.t0; if (p.t1 < p.t0 + 0.03) p.t1 = p.t0 + 0.03; }
  return bien / n;
}

/** Plan B, solo con las pausas de la voz: casa los puntos y comas del guion con los silencios del audio. x: audio mono. */
export function porPausas(palabras, x, sr) {
  const paso = Math.round(sr * 0.02), e = []; for (let i = 0; i + paso <= x.length; i += paso) { let s = 0; for (let j = i; j < i + paso; j++) s += x[j] * x[j]; e.push(Math.sqrt(s / paso)); }
  const orden = [...e].sort((a, b) => a - b), piso = orden[(orden.length * 0.08) | 0], alto = orden[(orden.length * 0.9) | 0], corte = piso + (alto - piso) * 0.1, habla = e.map((v) => v > corte);
  const ini = Math.max(0, habla.indexOf(true)) * 0.02, fin = (habla.lastIndexOf(true) + 1) * 0.02 || x.length / sr, S = [];
  for (let i = Math.round(ini / 0.02), a = -1; i <= fin / 0.02; i++) { if (!habla[i] && a < 0) a = i; if (habla[i] && a >= 0) { if (i - a >= 7) S.push([a * 0.02, i * 0.02]); a = -1; } }
  const B = palabras.map((p, i) => (p.pausa && i < palabras.length - 1 ? i : -1)).filter((i) => i >= 0), ac = [0]; palabras.forEach((p, i) => { ac[i + 1] = ac[i] + p.s; });
  const vozTotal = fin - ini - S.reduce((a, s) => a + s[1] - s[0], 0), seg = vozTotal / ac.at(-1), hab = (a, b) => { let t = b - a; for (const s of S) if (s[0] >= a - 0.001 && s[1] <= b + 0.001) t -= s[1] - s[0]; return t; };
  // Nodos: inicio, cada par (corte del guion, silencio), final. Se elige el camino con menos desvío.
  const nodos = [{ b: -1, i: 0, sale: ini, k: -1, c: 0 }], saltoB = 8, saltoS = 10;
  const costo = (de, i, llega, k) => { const espera = (ac[i] - ac[de.i]) * seg, real = hab(de.sale, llega); if (real <= 0.02) return 1e9; return (real - espera) ** 2 / (espera + 0.15); };
  B.forEach((iw, b) => S.forEach((s, k) => {
    let mejor = null, mc = 1e9; for (const d of nodos) { if (d.b >= b || d.k >= k || d.b < b - saltoB || d.k < k - saltoS && d.k >= 0) continue; let c = d.c + costo(d, iw + 1, s[0], k); for (let q = d.b + 1; q < b; q++) c += palabras[B[q]].pausa === 2 ? 0.5 : 0.08; for (let q = d.k + 1; q < k; q++) c += (S[q][1] - S[q][0]) * 0.6; if (c < mc) { mc = c; mejor = d; } }
    if (mejor && mc < 1e8) nodos.push({ b, k, i: iw + 1, llega: s[0], sale: s[1], c: mc - (palabras[iw].pausa === 2 ? 0.1 : 0), de: mejor });
  }));
  let mejor = nodos[0], mc = 1e9; for (const d of nodos) { let c = d.c + costo(d, palabras.length, fin); for (let q = d.b + 1; q < B.length; q++) c += palabras[B[q]].pausa === 2 ? 0.5 : 0.08; if (c < mc) { mc = c; mejor = d; } }
  const cad = []; for (let d = mejor; d; d = d.de) cad.unshift(d); cad.forEach((d, q) => { const s = cad[q + 1]; repartir(palabras, d.i, (s ? s.i : palabras.length) - 1, d.sale, s ? s.llega : fin); });
}

/** Índice de la palabra (o grupo de palabras) dentro de [desde, hasta]; -1 si no está. */
export function ubicar(palabras, texto, desde, hasta) {
  const b = String(texto || '').split(/\s+/).map(plano).filter(Boolean); if (!b.length) return -1;
  const igual = (a, c) => a === c, casi = (a, c) => c.length > 3 && a.length > 3 && (a.startsWith(c.slice(0, Math.max(4, c.length - 2))) || parecido(a, c) >= 0.72);
  for (const f of [igual, casi]) for (let i = desde; i + b.length - 1 <= hasta; i++) if (b.every((c, j) => f(palabras[i + j].n, c))) return i;
  const clave = b.reduce((a, c) => (c.length > a.length ? c : a), ''); if (b.length > 1) for (const f of [igual, casi]) for (let i = desde; i <= hasta; i++) if (f(palabras[i].n, clave)) return i;
  return -1;
}
