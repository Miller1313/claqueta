// Oído de Claqueta: Whisper dentro del navegador. La biblioteca se carga de su distribución oficial en npm (jsDelivr), con versión fija.
const MODELO = `onnx-community/whisper-${new URL(self.location.href).searchParams.get('m') || 'tiny'}_timestamped`;
const cargar = async (opciones) => { const { pipeline, env } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0'); env.allowLocalModels = false; env.backends.onnx.wasm.numThreads = 1; return pipeline('automatic-speech-recognition', MODELO, opciones); };
let listo;
self.onmessage = async ({ data }) => {
  try {
    const bajado = {};
    listo ||= cargar({ device: 'wasm', dtype: 'q8', progress_callback: (p) => { if (p.status === 'progress' && p.total) { bajado[p.file] = p.loaded; self.postMessage({ bajando: Object.values(bajado).reduce((a, b) => a + b, 0) }); } } });
    const oir = await listo.catch((e) => { listo = null; throw e; }), sr = 16000, x = data.audio, palabras = [];
    // Tramos de unos 25 s, cortados en el momento más silencioso para no partir palabras.
    for (let a = 0; a < x.length;) {
      let b = Math.min(x.length, a + 27 * sr);
      if (b < x.length) { let mejor = b, me = Infinity; for (let i = a + 19 * sr; i < b - 3200; i += 800) { let e = 0; for (let j = i; j < i + 3200; j += 4) e += x[j] * x[j]; if (e < me) { me = e; mejor = i + 1600; } } b = mejor; }
      self.postMessage({ oyendo: a / x.length });
      const r = await oir(x.subarray(a, b), { language: 'spanish', task: 'transcribe', return_timestamps: 'word' });
      for (const c of r.chunks || []) palabras.push({ texto: c.text, t0: c.timestamp[0] + a / sr, t1: (c.timestamp[1] ?? c.timestamp[0] + 0.4) + a / sr });
      a = b;
    }
    self.postMessage({ palabras });
  } catch (e) { self.postMessage({ error: e?.message || String(e) }); }
};
