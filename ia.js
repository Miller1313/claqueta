// Las IA que puede usar cada persona con su propia clave. Gemini es la principal.
import { memoria } from './util.js';
import { relevo } from './servidor.js';

const compatible = (base, extra = {}) => ({ clave, modelo, texto, senal }) => ({ url: `${base}/chat/completions`, senal, headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' }, body: { model: modelo, stream: true, messages: [{ role: 'user', content: texto }], ...extra }, leer: (j) => j.choices?.[0]?.delta?.content || j.choices?.[0]?.message?.content || '' });

export const PROVEEDORES = {
  gemini: {
    nombre: 'Gemini', costo: 'Gratis con límite diario', enlace: 'https://aistudio.google.com/apikey', modelo: '', ejemplo: 'AIza…',
    aviso: 'En el plan gratis, Google usa lo que recibe para mejorar sus productos.',
    async modelos(clave) { // siempre el Flash más nuevo que tenga la clave
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': clave } }).catch(() => null), j = r?.ok ? await r.json().catch(() => ({})) : {};
      const l = (j.models || []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace('models/', '').match(/^gemini-(\d+(?:\.\d+)?)-flash(-lite)?$/)).filter(Boolean).sort((a, b) => !!a[2] - !!b[2] || b[1] - a[1]).map((m) => m[0]);
      return l.length ? [...l.filter((m) => !m.endsWith('lite')).slice(0, 3), ...l.filter((m) => m.endsWith('lite')).slice(0, 1)] : ['gemini-flash-latest'];
    },
    pedido: ({ clave, modelo, texto, senal }) => ({ url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:streamGenerateContent?alt=sse`, senal, headers: { 'x-goog-api-key': clave, 'Content-Type': 'application/json' }, body: { contents: [{ role: 'user', parts: [{ text: texto }] }], generationConfig: { maxOutputTokens: 60000, thinkingConfig: { includeThoughts: true } } }, leer: (j) => (j.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('') }),
  },
  openrouter: { nombre: 'OpenRouter', costo: 'Tiene modelos gratis', enlace: 'https://openrouter.ai/settings/keys', modelo: 'openrouter/free', ejemplo: 'sk-or-…', aviso: 'Usa un modelo gratis salvo que escribas otro.', pedido: compatible('https://openrouter.ai/api/v1') },
  deepseek: { nombre: 'DeepSeek', costo: 'De pago', enlace: 'https://platform.deepseek.com/api_keys', modelo: 'deepseek-flash', ejemplo: 'sk-…', relevo: true, pedido: compatible('https://api.deepseek.com', { max_tokens: 32000 }) },
  claude: { nombre: 'Claude', costo: 'De pago', enlace: 'https://platform.claude.com/settings/keys', modelo: 'claude-sonnet-5-6', ejemplo: 'sk-ant-…', pedido: ({ clave, modelo, texto, senal }) => ({ url: 'https://api.anthropic.com/v1/messages', senal, headers: { 'x-api-key': clave, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true', 'Content-Type': 'application/json' }, body: { model: modelo, max_tokens: 32000, stream: true, messages: [{ role: 'user', content: texto }] }, leer: (j) => (j.type === 'content_block_delta' && j.delta?.text) || '' }) },
  openai: { nombre: 'ChatGPT', costo: 'De pago', enlace: 'https://platform.openai.com/api-keys', modelo: 'gpt-6.1-terra', ejemplo: 'sk-…', relevo: true, pedido: compatible('https://api.openai.com/v1') },
};

export const ajustesIA = () => ({ primera: 'gemini', claves: {}, modelos: {}, ...(memoria.leer('ia') || {}) });
export const guardarIA = (a) => memoria.guardar('ia', a);
export const hayIA = () => Object.values(ajustesIA().claves).some(Boolean);
const orden = (a) => [a.primera, ...Object.keys(PROVEEDORES).filter((p) => p !== a.primera)].filter((p) => a.claves[p]);

const esperar = (ms, senal) => new Promise((ok) => { const t = setTimeout(ok, ms); senal?.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });

/** Lee la respuesta a medida que llega: así la conexión no se corta mientras la IA piensa. */
async function leerEnVivo(r, leer, llega) {
  const d = r.body.getReader(), dec = new TextDecoder(); let resto = '', texto = '', fin = false, crudo = '';
  const linea = (l) => {
    if (!l.startsWith('data:')) { if (crudo.length < 1e6) crudo += l + '\n'; return; }
    const x = l.slice(5).trim(); if (x === '[DONE]') { fin = true; return; } let j; try { j = JSON.parse(x); } catch { return; }
    if (j.error) throw Object.assign(new Error(j.error.message || 'Error de la IA'), { otro: true });
    texto += leer(j) || ''; if (j.candidates?.[0]?.finishReason || j.choices?.[0]?.finish_reason || j.type === 'message_stop') fin = true; llega?.(texto.length);
  };
  for (;;) {
    let tope; const q = await Promise.race([d.read(), new Promise((_, mal) => { tope = setTimeout(() => mal(new TypeError('silencio')), 120000); })]).finally(() => clearTimeout(tope));
    if (q.done) break; resto += dec.decode(q.value, { stream: true }); const p = resto.split(/\r?\n/); resto = p.pop(); p.forEach(linea);
  }
  if (resto) linea(resto);
  if (!texto && crudo.trim().startsWith('{')) { try { texto = leer(JSON.parse(crudo)) || ''; fin = true; } catch { /* nada útil */ } }
  if (!fin) throw new TypeError('cortada'); return texto;
}

async function llamar(id, clave, modelo, texto, { senal, llega }) {
  const P = PROVEEDORES[id]; let sinPensar = false;
  for (let i = 0; ; i++) {
    const q = P.pedido({ clave, modelo, texto, senal }); if (sinPensar) delete q.body.generationConfig.thinkingConfig;
    const op = { method: 'POST', headers: q.headers, body: JSON.stringify(q.body), signal: senal }; let r = null;
    try {
      r = await fetch(q.url, op).catch((e) => { if (senal?.aborted || !P.relevo) throw e; return relevo(id, op).catch(() => { throw e; }); });
      if (r.ok) { const t = await leerEnVivo(r, q.leer, llega); if (t.trim()) return t; throw Object.assign(new Error(`${P.nombre} no devolvió texto. Inténtalo otra vez.`), { otro: true }); }
    } catch (e) {
      if (senal?.aborted || !(e instanceof TypeError)) throw e;
      if (i < 2) { llega?.(0, true); await esperar(2500 * (i + 1), senal); if (senal?.aborted) throw e; continue; }
      throw Object.assign(new Error(navigator.onLine === false ? 'Estás sin internet.' : `Se cortó la conexión con ${P.nombre} tres veces. Si usas VPN, prueba apagándola o cambiando de red, y deja esta pantalla abierta.`), { otro: true, red: true });
    }
    const j = await r.json().catch(() => ({})), m = (Array.isArray(j) ? j[0] : j).error?.message || j.message || '';
    if (r.status === 400 && id === 'gemini' && !sinPensar && /think/i.test(m)) { sinPensar = true; continue; }
    if (/location is not supported/i.test(m)) throw new Error('Gemini no acepta el país de tu VPN. Apágala o elige otro país.');
    if (r.status === 401 || r.status === 403 || (r.status === 400 && /api.?key/i.test(m))) throw new Error(`${P.nombre} rechazó la clave. Revísala en Ajustes.`);
    if (r.status === 402 || /insufficient|credit|balance|billing/i.test(m) && r.status !== 429) throw new Error(`Tu cuenta de ${P.nombre} no tiene saldo.`);
    if (r.status >= 500 && i < 2) { await esperar(4000 * (i + 1), senal); continue; }
    throw Object.assign(new Error(r.status === 429 ? `Se agotó por ahora el uso de ${P.nombre}. Espera unos minutos o agrega otra IA en Ajustes.` : r.status === 404 ? `${P.nombre} no tiene el modelo «${modelo}». Cámbialo en Ajustes.` : `${P.nombre} está saturado (${r.status}). ${m.slice(0, 140)}`), { otro: true });
  }
}

/** Pide un texto a la primera IA disponible; si falla, sigue con la próxima que tenga clave. */
export async function preguntar(texto, { avisar, solo, senal, llega } = {}) {
  const pantalla = await navigator.wakeLock?.request('screen').catch(() => null); // que no se apague a mitad
  try { return await elegirIA(texto, { avisar, solo, senal, llega }); } finally { pantalla?.release().catch(() => {}); }
}
async function elegirIA(texto, { avisar, solo, senal, llega }) {
  const a = ajustesIA(), lista = solo ? [solo] : orden(a); let ultimo = new Error('Agrega la clave de una IA en Ajustes. La de Gemini es gratis.');
  for (const id of lista) {
    const P = PROVEEDORES[id], clave = a.claves[id], modelos = a.modelos[id] ? [a.modelos[id]] : P.modelos ? await P.modelos(clave) : [P.modelo];
    for (const m of modelos) {
      avisar?.(P.nombre);
      try { return { texto: await llamar(id, clave, m, texto, { senal, llega }), ia: P.nombre }; } catch (e) { if (senal?.aborted) throw new Error('Cancelado.'); ultimo = e; if (!e.otro || e.red) break; }
    }
  }
  throw ultimo;
}
