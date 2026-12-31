// Lee clips MP4 cuadro por cuadro. Se compila a lib/clips.js (ver LEEME.md).
import { Input, BlobSource, MP4, QTFF, WEBM, VideoSampleSink } from 'mediabunny';
export class Clip {
  static async abrir(blob) {
    const c = new Clip(); c.entrada = new Input({ source: new BlobSource(blob), formats: [MP4, QTFF, WEBM] });
    const v = await c.entrada.getPrimaryVideoTrack(); if (!v || !(await v.canDecode())) { c.cerrar(); throw new Error('Este equipo no puede leer ese clip.'); }
    c.ini = await v.getFirstTimestamp(); c.dur = (await v.computeDuration()) - c.ini; c.w = v.displayWidth; c.h = v.displayHeight; c.sink = new VideoSampleSink(v); return c;
  }
  /** Deja en this.actual el cuadro del segundo t; al terminar el clip vuelve a empezar. */
  async ir(t) {
    const q = this.ini + (t % Math.max(0.1, this.dur - 0.05));
    if (!this.it || q < this.actual?.timestamp - 0.001 || q > (this.actual?.timestamp ?? q) + 2) { await this.soltar(); this.it = this.sink.samples(q); this.actual = (await this.it.next()).value || null; this.prox = (await this.it.next()).value || null; }
    while (this.prox && this.prox.timestamp <= q + 0.001) { this.actual?.close(); this.actual = this.prox; this.prox = (await this.it.next()).value || null; }
    return this.actual;
  }
  async soltar() { const it = this.it; this.it = null; this.actual?.close(); this.prox?.close(); this.actual = this.prox = null; await it?.return?.().catch?.(() => {}); }
  cerrar() { this.soltar(); this.entrada?.dispose?.(); }
}
