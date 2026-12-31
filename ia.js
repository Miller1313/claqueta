// Las IA que puede usar cada persona con su propia clave. Gemini es la principal.
import { memoria } from './util.js';
import { relevo } from './servidor.js';

const compatible = (base, extra = {}) => ({ clave, modelo, texto, senal }) => ({ url: `${base}/chat/completions`, senal, headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' }, body: { model: modelo, messages: [{ role: 'user', content: texto }], ...extra }, leer: (j) => j.choices?.[0]?.message?.content });

export const PROVEEDORES = {
  gemini: {
    nombre: 'Gemini', costo: 'Gratis con límite diario', enlace: 'https://aistudio.google.com/apikey', modelo: '', ejemplo: 'AIza…',
    aviso: 'En el plan gratis, Google usa lo que recibe para mejorar sus productos.',
    async modelos(clave) { // siempre el Flash más nuevo que tenga la clave
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': clave } }).catch(() => null), j = r?.ok ? await r.json().catch(() => ({})) : {};
      const l = (j.models || []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace('models/', '').match(/^gemini-(\d+(?:\.\d+)?)-flash(-lite)?$/)).filter(Boolean).sort((a, b) => !!a[2] - !!b[2] || b[1] - a[1]).map((m) => m[0]);
      return l.length ? [...l.filter((m) => !m.endsWith('lite')).slice(0, 3), ...l.filter((m) => m.endsWith('lite')).slice(0, 1)] : ['gemini-flash-latest'];
    },
    pedido: ({ clave, modelo, texto, senal }) => ({ url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, senal, headers: { 'x-goog-api-key': clave, 'Content-Type': 'application/json' }, body: { contents: [{ role: 'user', parts: [{ text: texto }] }] }, leer: (j) => (j.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('') }),
  },
  openrouter: { nombre: 'OpenRouter', costo: 'Tiene modelos gratis', enlace: 'https://openrouter.ai/settings/keys', modelo: 'openrouter/free', ejemplo: 'sk-or-…', aviso: 'Usa un modelo gratis salvo que escribas otro.', pedido: compatible('https://openrouter.ai/api/v1') },
  deepseek: { nombre: 'DeepSeek', costo: 'De pago', enlace: 'https://platform.deepseek.com/api_keys', modelo: 'deepseek-flash', ejemplo: 'sk-…', relevo: true, pedido: compatible('https://api.deepseek.com', { max_tokens: 32000 }) },
  claude: { nombre: 'Claude', costo: 'De pago', enlace: 'https://platform.claude.com/settings/keys', modelo: 'claude-sonnet-5-6', ejemplo: 'sk-ant-…', pedido: ({ clave, modelo, texto, senal }) => ({ url: 'https://api.anthropic.com/v1/messages', senal, headers: { 'x-api-key': clave, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true', 'Content-Type': 'application/json' }, body: { model: modelo, max_tokens: 20000, messages: [{ role: 'user', content: texto }] }, leer: (j) => (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('') }) },
  openai: { nombre: 'ChatGPT', costo: 'De pago', enlace: 'https://platform.openai.com/api-keys', modelo: 'gpt-6.1-terra', ejemplo: 'sk-…', relevo: true, pedido: compatible('https://api.openai.com/v1') },
};

export const ajustesIA = () => ({ primera: 'gemini', claves: {}, modelos: {}, ...(memoria.leer('ia') || {}) });
export const guardarIA = (a) => memoria.guardar('ia', a);
export const hayIA = () => Object.values(ajustesIA().claves).some(Boolean);
const orden = (a) => [a.primera, ...Object.keys(PROVEEDORES).filter((p) => p !== a.primera)].filter((p) => a.claves[p]);

async function llamar(id, clave, modelo, texto, senal) {
  const P = PROVEEDORES[id], q = P.pedido({ clave, modelo, texto, senal }), op = { method: 'POST', headers: q.headers, body: JSON.stringify(q.body), signal: senal };
  let r = await fetch(q.url, op).catch((e) => { if (senal?.aborted) throw e; return null; });
  if (!r && P.relevo) r = await relevo(id, op).catch(() => null); // si no acepta llamadas desde el navegador
  if (!r) throw new Error(`No se pudo conectar con ${P.nombre}. Revisa tu internet.`);
  const j = await r.json().catch(() => ({}));
  if (r.ok) { const t = q.leer(j); if (t?.trim()) return t; throw Object.assign(new Error(`${P.nombre} no devolvió texto. Inténtalo otra vez.`), { otro: true }); }
  const m = j.error?.message || j.message || '';
  if (r.status === 401 || r.status === 403 || (r.status === 400 && /api.?key/i.test(m))) throw new Error(`${P.nombre} rechazó la clave. Revísala en Ajustes.`);
  if (r.status === 402 || /insufficient|credit|balance|billing/i.test(m)) throw new Error(`Tu cuenta de ${P.nombre} no tiene saldo.`);
  throw Object.assign(new Error(r.status === 429 ? `Se agotó por ahora el uso de ${P.nombre}.` : r.status === 404 ? `${P.nombre} no tiene el modelo «${modelo}». Cámbialo en Ajustes.` : `${P.nombre} no respondió (${r.status}). ${m.slice(0, 140)}`), { otro: true });
}

/** Pide un texto a la primera IA disponible; si falla, sigue con la próxima que tenga clave. */
export async function preguntar(texto, { avisar, solo, senal } = {}) {
  const a = ajustesIA(), lista = solo ? [solo] : orden(a); let ultimo = new Error('Agrega la clave de una IA en Ajustes. La de Gemini es gratis.');
  for (const id of lista) {
    const P = PROVEEDORES[id], clave = a.claves[id], modelos = a.modelos[id] ? [a.modelos[id]] : P.modelos ? await P.modelos(clave) : [P.modelo];
    for (const m of modelos) {
      avisar?.(P.nombre);
      try { return { texto: await llamar(id, clave, m, texto, senal), ia: P.nombre }; } catch (e) { if (senal?.aborted) throw new Error('Cancelado.'); ultimo = e; if (!e.otro) break; }
    }
  }
  throw ultimo;
}
