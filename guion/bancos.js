// Fotos y clips gratis de Pexels y Pixabay, con la clave de cada persona.
import { memoria } from '../util.js';

export const BANCOS = {
  pexels: { nombre: 'Pexels', enlace: 'https://www.pexels.com/api/key/', casa: 'https://www.pexels.com', costo: 'Gratis, 200 búsquedas por hora' },
  pixabay: { nombre: 'Pixabay', enlace: 'https://pixabay.com/api/docs/', casa: 'https://pixabay.com', costo: 'Gratis, 100 búsquedas por minuto' },
};
export const clavesBancos = () => memoria.leer('bancos') || {};
export const guardarBancos = (c) => memoria.guardar('bancos', c);
export const hayBancos = () => Object.values(clavesBancos()).some(Boolean);

async function pedir(banco, url, cabeceras) {
  const N = BANCOS[banco].nombre, r = await fetch(url, { headers: cabeceras }).catch(() => { throw new Error(`No se pudo conectar con ${N}. Revisa tu internet.`); });
  if (r.ok) return r.json();
  throw new Error(r.status === 429 ? `Llegaste al límite de búsquedas de ${N}. Espera un rato.` : [400, 401, 403].includes(r.status) ? `${N} rechazó la clave. Revísala en Ajustes.` : `${N} no respondió (${r.status}).`);
}

const cerca = (l) => l.filter((f) => f.url && Math.min(f.w, f.h) >= 500).sort((a, b) => Math.min(a.w, a.h) - Math.min(b.w, b.h))[0] || l.filter((f) => f.url).sort((a, b) => b.w - a.w)[0]; // el más liviano que se vea bien
const FUENTE = {
  async pexels(clave, { q, clip, vertical, espanol, pagina }) {
    const p = new URLSearchParams({ query: q, per_page: 15, page: pagina, orientation: vertical ? 'portrait' : 'landscape', ...(espanol ? { locale: 'es-ES' } : {}) });
    const j = await pedir('pexels', `https://api.pexels.com/v1/${clip ? 'videos/' : ''}search?${p}`, { Authorization: clave });
    return clip ? (j.videos || []).map((v) => { const f = cerca((v.video_files || []).filter((x) => x.file_type === 'video/mp4').map((x) => ({ url: x.link, w: x.width || 0, h: x.height || 0 }))); return f && { id: `pexels-v${v.id}`, mini: v.image, url: f.url, autor: v.user?.name, enlace: v.url, seg: v.duration }; })
      : (j.photos || []).map((f) => ({ id: `pexels-${f.id}`, mini: f.src.medium, url: f.src.large2x || f.src.large, autor: f.photographer, enlace: f.url }));
  },
  async pixabay(clave, { q, clip, vertical, transparente, espanol, pagina }) {
    const p = new URLSearchParams({ key: clave, q: q.slice(0, 100), per_page: 15, page: pagina, safesearch: 'true', lang: espanol ? 'es' : 'en', ...(clip ? {} : { image_type: transparente ? 'all' : 'photo', orientation: transparente ? 'all' : vertical ? 'vertical' : 'horizontal', ...(transparente ? { colors: 'transparent' } : {}) }) });
    const j = await pedir('pixabay', `https://pixabay.com/api/${clip ? 'videos/' : ''}?${p}`);
    return (j.hits || []).map((h) => { const c = { id: `pixabay-${clip ? 'v' : ''}${h.id}`, autor: h.user, enlace: h.pageURL }; if (!clip) return { ...c, mini: h.previewURL && h.webformatURL, url: h.largeImageURL || h.webformatURL, transparente }; const f = cerca(Object.values(h.videos || {}).map((x) => ({ url: x.url, w: x.width, h: x.height }))); return f && { ...c, mini: h.videos.tiny?.thumbnail || h.videos.small?.thumbnail, url: f.url, seg: h.duration }; });
  },
};

const vistas = new Map(); // no repetir la misma búsqueda
/** Busca en los dos bancos. Si uno falla, sigue con el otro; solo da error si no quedó ninguno. */
export async function buscar(op) {
  const o = { clip: false, vertical: false, transparente: false, espanol: false, pagina: 1, ...op, q: op.q.trim() }, k = JSON.stringify(o); if (vistas.has(k)) return vistas.get(k);
  const claves = clavesBancos(), bancos = Object.keys(FUENTE).filter((b) => claves[b] && !(o.transparente && b === 'pexels')); if (!bancos.length) return [];
  const rs = await Promise.allSettled(bancos.map((b) => FUENTE[b](claves[b], o))), bien = rs.filter((r) => r.status === 'fulfilled').map((r) => r.value.filter((x) => x?.url && x.mini));
  if (!bien.length) throw rs[0].reason;
  const l = []; for (let i = 0; i < 15; i++) for (const b of bien) if (b[i]) l.push(b[i]); // intercalados, el mejor de cada uno primero
  if (bien.length === rs.length) vistas.set(k, l); return l;
}
export async function descargar(x) {
  const r = await fetch(x.url).catch(() => null); if (!r?.ok) throw new Error('No se pudo descargar esa imagen. Prueba con otra.');
  const b = await r.blob(); if (!b.size) throw new Error('Ese archivo llegó vacío. Prueba con otro.'); return b;
}
export async function probarBanco(banco, clave) {
  const l = (await FUENTE[banco](clave, { q: 'camel', pagina: 1 })).filter(Boolean); if (!l.length) throw new Error('La clave funciona, pero no llegaron fotos.'); await descargar({ url: l[0].mini });
}
export const deBanco = (id) => BANCOS[id.split('-')[0]]?.nombre || '';
