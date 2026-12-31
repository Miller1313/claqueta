// Graba la narración mientras se lee el guion en pantalla. El texto avanza solo cuando hay voz.
import { $, crear, boton, reloj } from '../util.js';
import { MAX_SEGUNDOS } from './texto.js';

const caja = $('#grabadora'), hoja = $('#grTexto'), nota = $('#grNota'), mandos = $('#grMandos'), nivel = $('#grNivel');
let ritmo = 1, limpiarTodo = null;
const decir = (t, mal) => { nota.className = mal ? 'mal' : 'nota'; nota.textContent = t; };
const MOTIVO = { NotAllowedError: 'No diste permiso para usar el micrófono. Actívalo en los permisos de la app o del navegador e inténtalo otra vez.', NotFoundError: 'No se encontró ningún micrófono.', NotReadableError: 'Otra app está usando el micrófono. Ciérrala e inténtalo otra vez.' };

/** Abre la grabadora. palabras y frases vienen de texto.js. Llama a alUsar(archivo) si la persona acepta la grabación. */
export function abrirGrabadora({ frases, palabras }, alUsar) {
  let corriente = null, ac = null, rec = null, trozos = [], cuadro = 0, estado = 'listo', hecho = 0, url = null, cuenta = 0, grabado = 0, sirve = false;
  const inicio = []; let total = 0; frases.forEach((f) => { inicio.push(total); for (let i = f.desde; i <= f.hasta; i++) total += 0.07 + palabras[i].s * 0.145; });
  const parrafos = frases.map((f, i) => crear('p', { textContent: f.texto, onclick: () => { hecho = inicio[i] + 0.001; marcar(true); } })); hoja.replaceChildren(...parrafos);
  let actual = -1; const marcar = (forzar) => { let i = inicio.length - 1; while (i > 0 && inicio[i] > hecho) i--; if (i === actual && !forzar) return; actual = i; parrafos.forEach((p, k) => { p.className = k === i ? 'ahora' : k < i ? 'leido' : ''; }); hoja.scrollTo({ top: parrafos[i].offsetTop - hoja.offsetTop - hoja.clientHeight * 0.25, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  const soltar = () => { cancelAnimationFrame(cuadro); clearInterval(cuenta); corriente?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); corriente = null; ac?.close().catch(() => {}); ac = null; nivel.value = 0; };
  const quitarUrl = () => { if (url) URL.revokeObjectURL(url); url = null; };
  limpiarTodo = () => { sirve = false; estado = 'cerrado'; if (rec?.state !== 'inactive') rec?.stop(); soltar(); quitarUrl(); };

  function pintar(...hijos) { mandos.replaceChildren(...hijos); }
  function alInicio(t = '', mal) {
    estado = 'listo'; hecho = 0; actual = -1; marcar(true); hoja.scrollTop = 0; $('#grReloj').textContent = '0:00'; $('#grRitmo').hidden = false;
    decir(t || 'Busca un lugar silencioso. El texto avanza con tu voz; si se adelanta o se atrasa, toca la frase por donde vas.', mal); pintar(boton('Empezar a grabar', empezar, 'btn crear ancho'));
  }
  async function empezar() {
    if (estado !== 'listo') return; estado = 'permiso'; decir('Pidiendo permiso para el micrófono…');
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('Este navegador no permite grabar. Usa Chrome, o graba con otra app y sube el archivo.');
      const s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, autoGainControl: true, echoCancellation: false } }); if (estado !== 'permiso') return s.getTracks().forEach((t) => t.stop());
      corriente = s; ac = new AudioContext(); await ac.resume().catch(() => {});
    } catch (e) { if (estado === 'permiso') alInicio(MOTIVO[e.name] || e.message, true); return; }
    let n = 3; estado = 'cuenta'; decir(`Empieza a leer en ${n}…`); pintar(boton('Cancelar', () => { soltar(); alInicio(); }, 'btn claro ancho'));
    cuenta = setInterval(() => { if (--n > 0) return decir(`Empieza a leer en ${n}…`); clearInterval(cuenta); grabar(); }, 800);
  }
  function grabar() {
    const tipo = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t)); trozos = []; grabado = 0; sirve = true;
    try { rec = new MediaRecorder(corriente, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 128000 }); } catch (e) { soltar(); return alInicio('No se pudo empezar a grabar. ' + e.message, true); }
    rec.ondataavailable = (e) => { if (e.data.size) trozos.push(e.data); }; rec.onstop = () => { const b = new Blob(trozos, { type: rec.mimeType || tipo || 'audio/webm' }); soltar(); if (sirve) alTerminar(b); };
    corriente.getAudioTracks()[0].onended = () => { if (rec.state !== 'inactive') rec.stop(); }; rec.start(1000); estado = 'grabando'; decir('Grabando. Lee la frase resaltada.');
    const a = ac.createAnalyser(); a.fftSize = 1024; ac.createMediaStreamSource(corriente).connect(a); const x = new Float32Array(1024); let antes = performance.now(), voz = 0, piso = 0.01;
    const pausa = boton('Pausar', () => { const p = rec.state === 'paused'; p ? rec.resume() : rec.pause(); estado = p ? 'grabando' : 'pausa'; pausa.textContent = p ? 'Pausar' : 'Seguir'; decir(p ? 'Grabando. Lee la frase resaltada.' : 'En pausa.'); }, 'btn claro');
    pintar(crear('div', { className: 'dobles' }, pausa, boton('Terminar', () => { if (rec.state !== 'inactive') rec.stop(); }, 'btn crear')));
    const paso = (t) => {
      const dt = Math.min(0.25, (t - antes) / 1000); antes = t; cuadro = requestAnimationFrame(paso); if (estado !== 'grabando') { nivel.value = 0; return; }
      a.getFloatTimeDomainData(x); let e = 0; for (const v of x) e += v * v; e = Math.sqrt(e / x.length); piso = e < piso ? e * 0.3 + piso * 0.7 : piso + (e - piso) * 0.0006; nivel.value = Math.min(1, e * 5); if (e > Math.max(0.008, piso * 2.5)) voz = t;
      grabado += dt; if (t - voz < 160) hecho = Math.min(total, hecho + dt * ritmo); marcar(); $('#grReloj').textContent = reloj(grabado); if (grabado >= MAX_SEGUNDOS - 2 && rec.state !== 'inactive') rec.stop();
    }; cuadro = requestAnimationFrame(paso);
  }
  function alTerminar(b) {
    estado = 'hecho'; $('#grRitmo').hidden = true; if (grabado < 2 || !b.size) return alInicio('La grabación quedó demasiado corta. Inténtalo otra vez.', true);
    quitarUrl(); url = URL.createObjectURL(b); const f = new File([b], `Tu grabación (${reloj(grabado)}).${/mp4/.test(b.type) ? 'm4a' : 'webm'}`, { type: b.type });
    decir(grabado >= MAX_SEGUNDOS - 2 ? 'Se llegó al máximo de unos 3 minutos. Escúchala antes de usarla.' : 'Escúchala antes de usarla.');
    pintar(crear('audio', { src: url, controls: true }), boton('Usar esta grabación', () => { caja.close(); alUsar(f); }, 'btn crear ancho'), boton('Grabar otra vez', () => { quitarUrl(); alInicio(); }, 'btn claro ancho'));
  }
  const pintarRitmo = () => { $('#grVel').textContent = `${Math.round(ritmo * 100)} %`; }; $('#grLento').onclick = () => { ritmo = Math.max(0.5, +(ritmo - 0.1).toFixed(1)); pintarRitmo(); }; $('#grRapido').onclick = () => { ritmo = Math.min(2, +(ritmo + 0.1).toFixed(1)); pintarRitmo(); }; pintarRitmo();
  caja.showModal(); alInicio();
}
caja.addEventListener('close', () => { limpiarTodo?.(); limpiarTodo = null; mandos.replaceChildren(); });
$('#grCerrar').onclick = () => caja.close();
