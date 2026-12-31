// Escucha la narración y encuentra el segundo exacto de cada palabra del guion.
import { alinear, porPausas } from './texto.js';
export async function leerAudio(blob) {
  const c = new OfflineAudioContext(1, 44100, 44100), b = await c.decodeAudioData(await blob.arrayBuffer()).catch(() => { throw new Error('No se pudo leer ese audio. Usa MP3, M4A, WAV u OGG.'); });
  const L = b.getChannelData(0), R = b.numberOfChannels > 1 ? b.getChannelData(1) : null; if (!R) return { x: L, dur: b.duration, b };
  const x = new Float32Array(L.length); for (let i = 0; i < x.length; i++) x[i] = (L[i] + R[i]) / 2; return { x, dur: b.duration, b };
}
async function a16k({ x }) { const c = new OfflineAudioContext(1, Math.ceil((x.length / 44100) * 16000), 16000), b = c.createBuffer(1, x.length, 44100); b.copyToChannel(x, 0); const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(); return (await c.startRendering()).getChannelData(0); }

let obrero;
function transcribir(audio, avisar, senal) {
  obrero ||= new Worker(new URL(`./transcribir.js?m=${new URLSearchParams(location.search).get('m') || 'tiny'}`, import.meta.url), { type: 'module' }); const w = obrero;
  return new Promise((ok, mal) => {
    let tope; const vida = () => { clearTimeout(tope); tope = setTimeout(() => fin(mal, new Error('Tardó demasiado.')), 180000); }, fin = (f, v) => { clearTimeout(tope); senal?.removeEventListener('abort', alto); w.onmessage = w.onerror = null; if (f === mal) { w.terminate(); obrero = null; } f(v); }, alto = () => fin(mal, new Error('Cancelado.'));
    senal?.addEventListener('abort', alto); vida();
    w.onmessage = ({ data: d }) => { vida(); if (d.palabras) fin(ok, d.palabras); else if (d.error) fin(mal, new Error(d.error)); else if (d.bajando != null) avisar?.(`Descargando el oído (solo la primera vez): ${Math.round(d.bajando / 1048576)} MB…`); else avisar?.(`Escuchando tu narración: ${Math.round(d.oyendo * 100)} %…`); };
    w.onerror = (e) => fin(mal, new Error(e.message || 'No se pudo iniciar.')); w.postMessage({ audio }, [audio.buffer]);
  });
}
/** Pone t0 y t1 a cada palabra. Devuelve { modo: 'exacto' | 'pausas', acierto, oido }. */
export async function sincronizar(palabras, audio, { avisar, senal } = {}) {
  let acierto = null, oido = '';
  try { avisar?.('Preparando el oído…'); const oidas = await transcribir(await a16k(audio), avisar, senal); oido = oidas.map((x) => x.texto.trim()).join(' ').slice(0, 400); acierto = alinear(palabras, oidas, audio.dur); if (acierto >= 0.35) return { modo: 'exacto', acierto, oido }; } catch (e) { if (senal?.aborted) throw e; console.warn('Oído:', e.message); }
  porPausas(palabras, audio.x, 44100); return { modo: 'pausas', acierto };
}
