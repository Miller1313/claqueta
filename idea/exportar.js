// Crea el MP4 en el propio teléfono o PC, sin subir nada.
import { Muxer, ArrayBufferTarget } from '../lib/mp4-muxer.js';
const FPS = 30;

async function codecVideo(W, H, tasa) {
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.42001f']) {
    const c = { codec, width: W, height: H, bitrate: tasa, framerate: FPS, avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch { /* siguiente */ }
  }
  return null;
}
async function codecAudio() {
  for (const c of [{ codec: 'mp4a.40.2', sampleRate: 44100, numberOfChannels: 2, bitrate: 160000 }, { codec: 'opus', sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 }]) {
    try { if ((await AudioEncoder.isConfigSupported(c)).supported) return c; } catch { /* siguiente */ }
  }
  return null;
}
const remuestrear = (x, de, a) => { if (de === a) return x; const n = Math.floor((x.length * a) / de), y = new Float32Array(n); for (let i = 0; i < n; i++) { const p = (i * de) / a, j = p | 0; y[i] = x[j] + ((x[j + 1] ?? x[j]) - x[j]) * (p - j); } return y; };

export async function exportar({ animador, W, H, dur, audio, avance, cancelado }) {
  if (!globalThis.VideoEncoder || !globalThis.AudioEncoder) throw new Error('Este navegador no puede crear videos. Usa Chrome actualizado en Android o en la PC.');
  const tasa = dur > 60 ? 4_500_000 : dur > 30 ? 6_000_000 : 8_000_000;
  let vc = await codecVideo(W, H, tasa), w = W, h = H;
  if (!vc) { w = Math.round(W / 3) * 2; h = Math.round(H / 3) * 2; vc = await codecVideo(w, h, tasa); }
  const ac = await codecAudio();
  if (!vc || !ac) throw new Error('Este equipo no tiene el codificador de video necesario. Prueba con Chrome en otro teléfono o PC.');
  const mux = new Muxer({ target: new ArrayBufferTarget(), fastStart: 'in-memory', video: { codec: 'avc', width: w, height: h, frameRate: FPS }, audio: { codec: ac.codec === 'opus' ? 'opus' : 'aac', sampleRate: ac.sampleRate, numberOfChannels: 2 } });
  let error = null; const mal = (e) => { error ||= e; };
  const ve = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: mal }), ae = new AudioEncoder({ output: (c, m) => mux.addAudioChunk(c, m), error: mal });
  const pantalla = await navigator.wakeLock?.request('screen').catch(() => null);
  try {
    ve.configure(vc); ae.configure(ac);
    const L = remuestrear(audio.L, audio.sr, ac.sampleRate), R = remuestrear(audio.R, audio.sr, ac.sampleRate), paso = 4096;
    for (let i = 0; i < L.length; i += paso) { const n = Math.min(paso, L.length - i), d = new Float32Array(n * 2); d.set(L.subarray(i, i + n)); d.set(R.subarray(i, i + n), n); const a = new AudioData({ format: 'f32-planar', sampleRate: ac.sampleRate, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / ac.sampleRate) * 1e6), data: d }); ae.encode(a); a.close(); }
    const total = Math.round(dur * FPS); let c, g; if (w !== W) { c = new OffscreenCanvas(w, h); g = c.getContext('2d'); }
    for (let i = 0; i < total; i++) {
      if (cancelado?.()) throw new Error('Cancelado.'); if (error) throw error;
      const b = await animador.cuadro(i / FPS); let fuente = b; if (c) { g.drawImage(b, 0, 0, w, h); fuente = c; }
      const f = new VideoFrame(fuente, { timestamp: Math.round((i / FPS) * 1e6), duration: Math.round(1e6 / FPS), alpha: 'discard' });
      ve.encode(f, { keyFrame: i % 60 === 0 }); f.close(); b.close();
      while (ve.encodeQueueSize > 5 && !error) await new Promise((r) => setTimeout(r, 4));
      if (i % 5 === 0) avance?.(i / total);
    }
    await ve.flush(); await ae.flush(); if (error) throw error;
    mux.finalize(); return new Blob([mux.target.buffer], { type: 'video/mp4' });
  } finally { for (const e of [ve, ae]) if (e.state !== 'closed') e.close(); pantalla?.release().catch(() => {}); }
}
