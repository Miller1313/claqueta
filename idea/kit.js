// Movimientos y dibujos listos para las animaciones. Corre aislado en un Worker:
// el código de la escena no puede usar internet ni leer los datos de la página.
(() => {
  const publicar = self.postMessage.bind(self);
  for (const n of ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'indexedDB', 'caches', 'BroadcastChannel', 'importScripts', 'Worker', 'postMessage', 'cookieStore', 'navigator']) {
    for (let o = self; o; o = Object.getPrototypeOf(o)) if (Object.prototype.hasOwnProperty.call(o, n)) try { delete o[n]; } catch { /* fijo */ }
    try { Object.defineProperty(self, n, { value: undefined }); } catch { /* fijo */ }
  }
  const FUENTES = { divertida: '700 {}px Fredoka', fuerte: '850 {}px Archivo', elegante: '500 {}px Newsreader', tecno: '700 {}px Sora' };
  const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const TAU = Math.PI * 2;
  let lienzo, g, k, dibujar;
  /** Vuelve al estado inicial del lienzo. borrar: además lo deja vacío. */
  function neutro(borrar) {
    for (let i = 0; i < 60; i++) g.restore(); g.setTransform(1, 0, 0, 1, 0, 0);
    Object.assign(g, { globalAlpha: 1, globalCompositeOperation: 'source-over', filter: 'none', shadowBlur: 0, shadowColor: 'transparent', shadowOffsetX: 0, shadowOffsetY: 0, imageSmoothingEnabled: true, imageSmoothingQuality: 'high', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter' }); g.setLineDash([]);
    if (borrar) g.clearRect(0, 0, lienzo.width, lienzo.height); g.save();
  }

  function crearKit({ W, H, dur, piezas }) {
    const sonidos = []; let preparando = true, desfase = 0;
    const azar = (i, s = 0) => { const x = Math.sin((i + 1) * 127.1 + (s + 1) * 311.7) * 43758.5453; return x - Math.floor(x); };
    const k = {
      W, H, dur, g, t: 0, vertical: H > W,
      azar, lerp: (a, b, p) => a + (b - a) * p, limitar: lim,
      tramo: (t, a, b) => lim((t - a) / (b - a || 1e-6)),
      suave: (t, a = 0, b = 1) => { const x = lim((t - a) / (b - a || 1e-6)); return x * x * (3 - 2 * x); },
      frenar: (t, a = 0, b = 1) => 1 - (1 - lim((t - a) / (b - a || 1e-6))) ** 3,
      rebote: (t, a = 0, b = 1) => { const x = lim((t - a) / (b - a || 1e-6)); return x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2; },
      onda: (t, vel = 1, amp = 1, fase = 0) => Math.sin(t * vel * TAU + fase) * amp,
      arco(t, t0, t1, p0, p1, altura) { const p = lim((t - t0) / (t1 - t0 || 1e-6)); return { x: k.lerp(p0.x, p1.x, p), y: k.lerp(p0.y, p1.y, p) - 4 * altura * p * (1 - p), p }; },
      sonido(tipo, t) { if (preparando && t >= 0 && t < k.dur) sonidos.push({ tipo, t: +t + desfase }); },
      tamano(id) { const b = piezas[id]?.[0]; return b ? { ancho: b.width, alto: b.height, proporcion: b.width / b.height } : { ancho: 100, alto: 100, proporcion: 1 }; },

      pieza(id, x, y, o = {}) {
        const l = piezas[id] || [], b = l[o.pose != null ? Math.abs(Math.floor(o.pose)) % (l.length || 1) : Math.floor(k.t * (o.posesPorSegundo || 9)) % (l.length || 1)];
        const pr = b ? b.width / b.height : 1;
        let w = o.ancho, h = o.alto; if (w == null && h == null) h = H * 0.2; if (w == null) w = h * pr; if (h == null) h = w / pr;
        if (![x, y, w, h].every(Number.isFinite)) return;
        const e = o.escala ?? 1, ay = o.ancla === 'abajo' ? -h : o.ancla === 'arriba' ? 0 : -h / 2;
        g.save(); g.translate(x, y); g.rotate(((o.giro || 0) * Math.PI) / 180);
        g.scale(e * (o.escalaX ?? 1) * (o.voltear ? -1 : 1), e * (o.escalaY ?? 1)); g.globalAlpha *= lim(o.opacidad ?? 1);
        if (o.sombra) { g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = h * 0.08; g.shadowOffsetY = h * 0.04; }
        if (b) g.drawImage(b, -w / 2, ay, w, h);
        else { g.fillStyle = '#ff5fa2'; g.beginPath(); g.roundRect(-w / 2, ay, w, h, 20); g.fill(); }
        g.restore();
      },
      parallax(id, o = {}) {
        const pr = k.tamano(id).proporcion, w = o.ancho ?? (o.alto ? o.alto * pr : W * 0.5), paso = w + (o.separacion ?? 0), d = ((o.t ?? k.t) * (o.velocidad ?? 60)) % paso;
        for (let x = -d - paso; x < W + paso; x += paso) k.pieza(id, x + w / 2, o.y ?? H, { ancho: w, alto: o.alto, ancla: 'abajo', opacidad: o.opacidad });
      },

      cielo(arriba = '#4fb4ff', abajo = '#d9f3ff', o = {}) {
        const d = g.createLinearGradient(0, 0, 0, H); d.addColorStop(0, arriba); d.addColorStop(1, abajo); g.fillStyle = d; g.fillRect(-W, -H, W * 3, H * 3);
        if (o.estrellas) for (let i = 0; i < 90; i++) { g.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(k.t * 1.5 + i)); g.fillStyle = '#fff'; g.beginPath(); g.arc(azar(i) * W, azar(i, 1) * H * 0.75, 1.5 + azar(i, 2) * 4, 0, TAU); g.fill(); }
        g.globalAlpha = 1;
        if (o.sol) { const s = { x: W * 0.78, y: H * 0.16, r: Math.min(W, H) * 0.1, color: '#ffe066', ...(o.sol === true ? {} : o.sol) }; g.fillStyle = s.color; g.globalAlpha = 0.25; g.beginPath(); g.arc(s.x, s.y, s.r * (1.35 + 0.05 * Math.sin(k.t * 2)), 0, TAU); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(s.x, s.y, s.r, 0, TAU); g.fill(); }
      },
      nubes(o = {}) {
        const n = o.cantidad ?? 5; g.fillStyle = o.color || '#ffffff'; g.save(); g.globalAlpha = o.opacidad ?? 0.9;
        for (let i = 0; i < n; i++) {
          const s = Math.min(W, H) * (0.05 + 0.05 * azar(i, 3)), an = W + s * 10; let x = (azar(i, 4) * an - k.t * (o.velocidad ?? 40) * (0.5 + azar(i, 5))) % an; if (x < 0) x += an; x -= s * 5; const y = H * (0.05 + 0.38 * azar(i, 6));
          g.beginPath(); for (const [a, b, r] of [[-1.7, 0.2, 0.9], [-0.6, -0.4, 1.25], [0.7, -0.2, 1.1], [1.8, 0.25, 0.8]]) { g.moveTo(x + (a + r) * s, y + b * s); g.arc(x + a * s, y + b * s, r * s, 0, TAU); } g.rect(x - 1.8 * s, y, 3.6 * s, s * 1.05); g.fill();
        }
        g.restore();
      },
      colinas(o = {}) {
        const y = o.y ?? H * 0.8, a = o.alto ?? H * 0.06, d = k.t * (o.velocidad ?? 40); g.fillStyle = o.color || '#58b368'; g.beginPath(); g.moveTo(-20, H + 20);
        for (let x = -20; x <= W + 20; x += 20) g.lineTo(x, y - a * (Math.sin((x + d) / 210) + 0.5 * Math.sin((x + d) / 90 + 2))); g.lineTo(W + 20, H + 20); g.fill();
      },
      ciudad(o = {}) {
        const y = o.y ?? H, an = o.ancho ?? W * 0.15, d = k.t * (o.velocidad ?? 40), i0 = Math.floor(d / an);
        for (let i = i0 - 1; (i - i0) * an < W + an * 2; i++) {
          const x = i * an - d, al = (o.alto ?? H * 0.35) * (0.5 + 0.5 * azar(i, 7)); g.fillStyle = o.color || '#7c9bd6'; g.fillRect(x, y - al, an * 0.94, al + H);
          if (o.ventanas !== false) { g.fillStyle = o.ventanas || 'rgba(255,255,255,.28)'; const c = an / 5; for (let a = 0; a < 3; a++) for (let b = 0; b * c * 1.7 < al; b++) if (azar(i * 31 + a * 7 + b, 8) > 0.35) g.fillRect(x + c * (0.75 + a * 1.25), y - al + c * (0.8 + b * 1.7), c * 0.75, c); }
        }
      },

      texto(s, x, y, o = {}) {
        s = String(s); let tam = o.tamano ?? Math.min(W, H) * 0.09; const t = k.t, t0 = o.t0 ?? 0, t1 = o.t1 ?? Infinity; if (t < t0 || t > t1) return;
        const max = o.maxAncho ?? W * 0.88, fu = FUENTES[o.fuente] || FUENTES.divertida; let lineas;
        for (;;) {
          g.font = fu.replace('{}', tam); lineas = [];
          for (const parr of s.split('\n')) { let l = ''; for (const w of parr.split(' ')) { const m = l ? l + ' ' + w : w; if (l && g.measureText(m).width > max) { lineas.push(l); l = w; } else l = m; } lineas.push(l); }
          if (tam < 24 || lineas.every((l) => g.measureText(l).width <= max)) break; tam *= 0.92;
        }
        const en = o.entrada ?? 'rebote', p = lim((t - t0) / 0.5), sal = t1 < Infinity ? lim((t1 - t) / 0.25) : 1;
        g.save(); g.translate(x, y); g.textAlign = o.alinear || 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
        if (en === 'rebote') g.scale(Math.max(0.001, k.rebote(p)), Math.max(0.001, k.rebote(p))); else if (en === 'subir') { g.translate(0, (1 - k.frenar(p)) * tam); g.globalAlpha *= p; }
        g.globalAlpha *= sal; if (o.giro) g.rotate((o.giro * Math.PI) / 180);
        let quedan = en === 'maquina' ? Math.floor((t - t0) * 18) : Infinity;
        lineas.forEach((l, i) => { const v = l.slice(0, Math.max(0, quedan)); quedan -= l.length; const yy = (i - (lineas.length - 1) / 2) * tam * 1.12; if (o.borde !== false) { g.strokeStyle = o.borde || 'rgba(20,24,50,.9)'; g.lineWidth = o.grosor ?? tam * 0.2; g.strokeText(v, 0, yy); } g.fillStyle = o.color || '#fff'; g.fillText(v, 0, yy); });
        g.restore();
      },
      globo(s, x, y, o = {}) {
        const t0 = o.t0 ?? 0, t1 = o.t1 ?? Infinity; if (k.t < t0 || k.t > t1) return; const tam = o.tamano ?? Math.min(W, H) * 0.05; g.font = FUENTES.divertida.replace('{}', tam);
        const max = o.maxAncho ?? W * 0.45, ls = []; let l = ''; for (const w of String(s).split(' ')) { const m = l ? l + ' ' + w : w; if (l && g.measureText(m).width > max) { ls.push(l); l = w; } else l = m; } ls.push(l);
        const w = Math.max(...ls.map((q) => g.measureText(q).width)) + tam * 1.4, h = ls.length * tam * 1.15 + tam, e = Math.max(0.001, k.rebote(k.t, t0, t0 + 0.4));
        g.save(); g.translate(x, y); g.scale(e, e); g.fillStyle = '#fff'; g.strokeStyle = '#1b2140'; g.lineWidth = tam * 0.12; g.beginPath(); g.roundRect(-w / 2, -h - tam * 0.7, w, h, tam * 0.6); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(-tam * 0.45, -tam * 0.78); g.lineTo(0, 0); g.lineTo(tam * 0.45, -tam * 0.78); g.fill(); g.stroke(); g.fillRect(-tam * 0.38, -tam * 0.9, tam * 0.76, tam * 0.2);
        g.fillStyle = '#1b2140'; g.textAlign = 'center'; g.textBaseline = 'middle'; ls.forEach((q, i) => g.fillText(q, 0, -h - tam * 0.7 + tam * 1.05 + i * tam * 1.15)); g.restore();
      },
      marcador(n, o = {}) {
        const s = Math.min(W, H) * 0.085, x = o.x ?? W * 0.07, y = o.y ?? H * 0.07, txt = String(Math.round(n)); g.save(); g.font = FUENTES.divertida.replace('{}', s); const w = g.measureText(txt).width + s * (o.pieza ? 2.3 : 1.2);
        g.fillStyle = 'rgba(20,24,50,.62)'; g.beginPath(); g.roundRect(x, y - s * 0.8, w, s * 1.6, s * 0.8); g.fill(); g.restore();
        if (o.pieza) k.pieza(o.pieza, x + s * 0.95, y, { alto: s * 1.15, pose: 0 }); k.texto(txt, x + s * (o.pieza ? 1.75 : 0.6), y + s * 0.04, { tamano: s, alinear: 'left', entrada: 'ninguna', borde: false, color: o.color });
      },

      particulas(o = {}) {
        const t = k.t - (o.t0 ?? 0), d = o.duracion ?? 0.8; if (t < 0 || t > d) return; const p = t / d, n = Math.min(120, o.cantidad ?? 16), f = (o.fuerza ?? 1) * Math.min(W, H) * 0.3, cs = [].concat(o.color || (o.tipo === 'humo' ? '#ffffff' : ['#ffd23f', '#ff6b6b', '#4dd4ac', '#5b8cff'])), s = (o.tamano ?? Math.min(W, H) * 0.018);
        g.save(); for (let i = 0; i < n; i++) { const a = o.tipo === 'humo' ? Math.PI + azar(i, 9) * Math.PI : azar(i, 9) * TAU, v = f * (0.35 + 0.65 * azar(i, 10)) * (o.tipo === 'humo' ? 0.35 : 1), x = o.x + Math.cos(a) * v * k.frenar(p), y = o.y + Math.sin(a) * v * k.frenar(p) + (o.tipo === 'humo' ? 0 : f * 0.7 * p * p); g.globalAlpha = (1 - p) * (o.tipo === 'humo' ? 0.7 : 1); g.fillStyle = cs[i % cs.length]; g.beginPath(); if (o.tipo === 'confeti') { g.save(); g.translate(x, y); g.rotate(a + t * 9); g.fillRect(-s, -s / 2, s * 2, s); g.restore(); } else { g.arc(x, y, s * (o.tipo === 'humo' ? 1.2 + p * 2 : 1 - p * 0.6), 0, TAU); g.fill(); } } g.restore();
      },
      caida(o = {}) {
        const n = Math.min(200, o.cantidad ?? 60), tipo = o.tipo || 'nieve', cs = [].concat(o.color || { lluvia: '#bfe3ff', nieve: '#fff', burbujas: 'rgba(255,255,255,.55)', petalos: ['#ff9ec4', '#ffc4dc'], confeti: ['#ffd23f', '#ff6b6b', '#4dd4ac', '#5b8cff'] }[tipo] || '#fff'), s = Math.min(W, H) * 0.012;
        g.save(); for (let i = 0; i < n; i++) { const v = H * (tipo === 'lluvia' ? 1.5 : 0.22) * (0.6 + 0.8 * azar(i, 11)) * (tipo === 'burbujas' ? -1 : 1), al = H * 1.1; let y = (azar(i, 12) * al + v * (k.t - (o.t0 ?? 0))) % al; if (y < 0) y += al; y -= H * 0.05; const x = azar(i, 13) * W + (tipo === 'lluvia' ? 0 : Math.sin(k.t * 1.6 + i) * s * 3), r = s * (0.6 + azar(i, 14)); g.fillStyle = cs[i % cs.length];
          if (tipo === 'lluvia') g.fillRect(x, y, r * 0.35, r * 5); else if (tipo === 'confeti' || tipo === 'petalos') { g.save(); g.translate(x, y); g.rotate(k.t * (1 + azar(i, 15) * 4) + i); g.scale(1, Math.abs(Math.cos(k.t * 3 + i)) + 0.2); tipo === 'petalos' ? (g.beginPath(), g.ellipse(0, 0, r * 1.5, r * 0.8, 0, 0, TAU), g.fill()) : g.fillRect(-r, -r * 0.7, r * 2, r * 1.4); g.restore(); } else { g.beginPath(); g.arc(x, y, r * (tipo === 'burbujas' ? 1.8 : 1), 0, TAU); g.fill(); } } g.restore();
      },
      camara(o, fn) { g.save(); g.translate(W / 2, H / 2); g.scale(o.zoom ?? 1, o.zoom ?? 1); g.rotate(((o.giro || 0) * Math.PI) / 180); g.translate(-(o.x ?? W / 2), -(o.y ?? H / 2)); fn(); g.restore(); },
      temblor(t0, o = {}) { const t = k.t - t0, d = o.duracion ?? 0.5; if (t < 0 || t > d) return { x: 0, y: 0 }; const f = (o.fuerza ?? 1) * Math.min(W, H) * 0.02 * (1 - t / d); return { x: Math.sin(t * 90) * f, y: Math.cos(t * 77) * f }; },

      /** Objetos que vienen de frente hacia la cámara, con profundidad: volar entre nubes, edificios o árboles. */
      vuelo(id, o = {}) {
        const n = Math.min(60, o.cantidad ?? 16), hz = o.horizonte ?? H * 0.5, cx = o.x ?? W / 2, d = (o.t ?? k.t) * (o.velocidad ?? 1) * 0.16, l = [];
        for (let i = 0; i < n; i++) { const u = i / n + d, v = Math.floor(u), z = 1 - (u - v); l.push([z, i + v * n]); }
        l.sort((a, b) => b[0] - a[0]).forEach(([z, i]) => {
          const e = 1 / (0.06 + z * 1.5), lado = o.lados === false ? (azar(i, 30) - 0.5) * 2 : (i % 2 ? 1 : -1) * (0.55 + 0.75 * azar(i, 30)), x = cx + lado * W * (o.apertura ?? 0.16) * e, h = (o.alto ?? H * 0.12) * e * (0.7 + 0.6 * azar(i, 31));
          const y = o.flota ? hz + (azar(i, 32) - 0.5) * 2 * H * 0.16 * e : hz + (o.suelo ?? H * 0.045) * e; if (x < -W * 1.5 || x > W * 2.5) return;
          k.pieza(id, x, y, { alto: h, ancla: o.flota ? 'centro' : 'abajo', opacidad: lim((1 - z) * 5) * lim(z * 9), pose: i });
        });
      },
      /** Une escenas: [[segundos, (k) => dibujar], ...]. Cada una tiene su propio tiempo desde 0. */
      secuencia(lista, transiciones = []) {
        const total = k.dur, copia = new OffscreenCanvas(W, H), cg = copia.getContext('2d'), D = 0.6; let t0 = 0;
        const es = lista.map(([d, f]) => { const e = { t0, d }; desfase = t0; k.dur = d; e.dib = f(k); if (typeof e.dib !== 'function') e.dib = e.dib?.dibujar?.bind(e.dib); if (typeof e.dib !== 'function') throw new Error('Cada escena debe terminar con: return function dibujar(t) { ... }'); t0 += d; return e; });
        desfase = 0; k.dur = total; es.slice(1).forEach((e) => k.sonido('viento', e.t0 - 0.2));
        const pintar = (e, t) => { neutro(true); k.t = t; k.dur = e.d; e.dib(t); };
        return function dibujar(t) {
          let i = es.length - 1; while (i > 0 && t < es[i].t0) i--; const e = es[i], p = lim((t - e.t0) / D);
          if (i && p < 1) { pintar(es[i - 1], es[i - 1].d - 0.001 + 0); cg.clearRect(0, 0, W, H); cg.drawImage(lienzo, 0, 0); }
          pintar(e, t - e.t0);
          if (i && p < 1) { neutro(); const q = k.suave(p), tr = transiciones[(i - 1) % (transiciones.length || 1)] || ['fundido', 'barrido', 'zoom'][(i - 1) % 3]; if (tr === 'barrido') g.drawImage(copia, -W * q, 0); else { g.globalAlpha = 1 - q; if (tr === 'zoom') { g.translate(W / 2, H / 2); g.scale(1 + q * 0.6, 1 + q * 0.6); g.translate(-W / 2, -H / 2); } g.drawImage(copia, 0, 0); } }
          k.dur = total;
        };
      },

      /** Personaje que corre y salta de plataforma en plataforma recogiendo premios. */
      corredor(o = {}) {
        const hp = o.altoPersonaje ?? H * (k.vertical ? 0.15 : 0.26), wp = hp * k.tamano(o.personaje).proporcion, xp = o.xPersonaje ?? W * (k.vertical ? 0.34 : 0.28), v = o.velocidad ?? W * (k.vertical ? 0.62 : 0.4), tj = o.tiempoSalto ?? 0.8, hj = o.altoSalto ?? H * (k.vertical ? 0.13 : 0.24), sMin = o.sueloMin ?? H * 0.6, sMax = o.sueloMax ?? H * 0.78, m = wp * 0.42;
        const plats = [], premios = []; let t = -0.6;
        for (let i = 0; t < k.dur + 2.5; i++) { const correr = (o.tiempoCarrera ?? 0.75) * (0.8 + 0.5 * azar(i, 20)), y = k.lerp(sMin, sMax, azar(i, 21)); plats.push({ i, llega: t, sale: t + correr, y, x0: v * t - m, x1: v * (t + correr) + m }); t += correr + tj; }
        const fin = o.hasta ?? k.dur;
        if (o.premio) plats.forEach((p, i) => { const s = plats[i + 1]; if (!s) return; const n = o.premiosPorSalto ?? 3; for (let j = 1; j <= n; j++) { const q = j / (n + 1), tt = p.sale + q * tj; premios.push({ t: tt, x: v * tt, y: k.lerp(p.y, s.y, q) - 4 * hj * q * (1 - q) - hp * 0.5 }); } premios.push({ t: (p.llega + p.sale) / 2, x: v * (p.llega + p.sale) / 2, y: p.y - hp * 0.5 }); });
        const vale = premios.filter((q) => q.t > 0.2 && q.t < fin - 0.1).sort((a, b) => a.t - b.t);
        plats.forEach((p) => { if (p.sale > 0 && p.sale < fin) k.sonido('salto', p.sale); }); vale.forEach((q) => k.sonido('moneda', q.t));
        const estado = (t) => { let p = plats[0]; for (const q of plats) if (q.llega <= t) p = q; else break; const s = plats[p.i + 1]; if (t <= p.sale || !s) return { y: p.y, aire: false, p, desde: t - p.llega }; const q = (t - p.sale) / tj; return { y: k.lerp(p.y, s.y, q) - 4 * hj * q * (1 - q), aire: true, q, p }; };
        return {
          puntos: (t = k.t) => vale.filter((q) => q.t <= t).length * (o.valor ?? 1), estado,
          posicion: (t = k.t) => ({ x: xp, y: estado(t).y - hp / 2 }),
          dibujar(t = k.t) {
            const cam = v * t - xp, e = estado(t);
            for (const p of plats) { const a = p.x0 - cam, w = p.x1 - p.x0; if (a > W + 50 || a + w < -50) continue; const nat = w / k.tamano(o.plataforma).proporcion; k.pieza(o.plataforma, a + w / 2, p.y, { ancho: w, alto: Math.max(nat, H - p.y + 40), ancla: 'arriba' }); }
            for (const q of vale) { const x = q.x - cam, d = t - q.t, r = hp * (o.tamanoPremio ?? 0.36); if (x > W + r) break; if (d < 0) k.pieza(o.premio, x, q.y + Math.sin(t * 5 + q.t * 9) * r * 0.1, { alto: r, escalaX: 0.25 + 0.75 * Math.abs(Math.cos(t * 3 + q.t)) }); else if (d < 0.45) { k.pieza(o.premio, xp + (x - xp) * 0.3, q.y - d * hp * 1.6, { alto: r, escala: 1 + d, opacidad: 1 - d / 0.45 }); k.particulas({ t0: q.t, x, y: q.y, cantidad: 8, fuerza: 0.35, duracion: 0.45, color: ['#ffe88a', '#fff'] }); } }
            if (!e.aire && e.p.llega > 0) k.particulas({ tipo: 'humo', t0: e.p.llega, x: xp - v * e.desde, y: e.p.y, cantidad: 9, duracion: 0.45, fuerza: 0.8 });
            const ap = e.aire ? 0 : Math.max(0, 1 - e.desde / 0.16), paso = e.aire ? 0 : Math.abs(Math.sin(t * 13)) * hp * 0.045;
            k.pieza(o.personaje, xp, e.y - paso, { alto: hp, ancla: 'abajo', escalaY: 1 - 0.2 * ap + (e.aire ? 0.07 * (1 - e.q) : 0), escalaX: 1 + 0.16 * ap - (e.aire ? 0.05 * (1 - e.q) : 0), giro: e.aire ? -14 + 28 * e.q : Math.sin(t * 13) * 2.5, pose: e.aire ? 0 : undefined });
          },
        };
      },
    };
    return { k, sonidos, cerrar: () => { preparando = false; } };
  }

  // Acabado de cada estilo, sobre el cuadro ya dibujado.
  let aux, ag, grano;
  function acabado(estilo, W, H, t) {
    const limpiar = () => neutro(), copia = (w, h) => { aux ||= new OffscreenCanvas(w, h); if (aux.width !== w || aux.height !== h) { aux.width = w; aux.height = h; } ag = aux.getContext('2d'); ag.clearRect(0, 0, w, h); ag.imageSmoothingQuality = 'high'; ag.drawImage(lienzo, 0, 0, w, h); };
    const papel = (fuerza, modo) => { if (!grano) { grano = new OffscreenCanvas(256, 256); const c = grano.getContext('2d'), im = c.createImageData(256, 256); let s = 9; for (let i = 0; i < im.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = 110 + (s % 146); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } c.putImageData(im, 0, 0); } g.globalCompositeOperation = modo; g.globalAlpha = fuerza; g.scale(2.4, 2.4); g.fillStyle = g.createPattern(grano, 'repeat'); g.fillRect(0, 0, W, H); };
    if (estilo === 'pixel') { const q = Math.round(Math.min(W, H) / 154); copia(Math.round(W / q), Math.round(H / q)); limpiar(); g.imageSmoothingEnabled = false; g.drawImage(aux, 0, 0, W, H); }
    else if (estilo === 'neon') { copia(Math.round(W / 14), Math.round(H / 14)); limpiar(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.55; g.imageSmoothingQuality = 'high'; g.drawImage(aux, 0, 0, W, H); }
    else if (estilo === 'retro') { limpiar(); g.globalAlpha = 0.16; g.fillStyle = '#ff9a3d'; g.globalCompositeOperation = 'soft-light'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.14; g.fillStyle = '#000'; for (let y = (t * 40) % 6; y < H; y += 6) g.fillRect(0, y, W, 2); g.globalAlpha = 1; const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(20,5,30,.5)'); g.fillStyle = v; g.fillRect(0, 0, W, H); }
    else if (estilo === 'papel' || estilo === 'acuarela') { limpiar(); papel(estilo === 'papel' ? 0.22 : 0.34, 'multiply'); limpiar(); papel(0.12, 'screen'); }
    else if (estilo === 'pizarra') { limpiar(); papel(0.3, 'multiply'); }
  }
  let estilo, tam;
  const motivo = (e) => `${e?.message || e}${/<anonymous>|blob:/.test(e?.stack || '') ? ` (línea ${(+(e.stack.match(/:(\d+):\d+\)?(\n|$)/)?.[1] || 0) - self.__desde) || '?'})` : ''}`;
  self.addEventListener('message', async ({ data: d }) => {
    try {
      if (d.tipo === 'montar') {
        for (const [n, b, ops] of d.fuentes) { const f = new FontFace(n, b, ops); self.fonts.add(await f.load()); }
        lienzo = new OffscreenCanvas(d.W, d.H); g = lienzo.getContext('2d'); g.imageSmoothingQuality = 'high';
        estilo = d.estilo; tam = [d.W, d.H]; const c = crearKit(d); k = c.k; const r = self.__escena(k); dibujar = typeof r === 'function' ? r : r?.dibujar?.bind(r); c.cerrar();
        if (typeof dibujar !== 'function') throw new Error('El código debe terminar con: return function dibujar(t) { ... }');
        publicar({ tipo: 'listo', sonidos: c.sonidos });
      } else {
        neutro(true); k.t = d.t; dibujar(d.t); acabado(estilo, ...tam, d.t); const b = lienzo.transferToImageBitmap(); publicar({ tipo: 'cuadro', b }, [b]);
      }
    } catch (e) { publicar({ tipo: 'error', mensaje: motivo(e) }); }
  });
})();
