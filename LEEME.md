# Claqueta

Crea videos MP4 gratis de dos formas:

- **Desde una idea:** la IA escribe una animación, cambias sus piezas por tus imágenes y el video se crea en el propio teléfono o PC. No usa servidor.
- **Promocionar un sistema:** graba las pantallas reales de un sistema web. Usa el servidor de `servidor/` y el repositorio privado `claqueta-videos`.

La web se publica con GitHub Pages desde la rama `main`.

| Archivo | Qué hace |
|---|---|
| `index.html`, `estilo.css`, `app.js` | Pantallas, ajustes, mis videos e invitados |
| `ia.js` | Gemini, OpenRouter, DeepSeek, Claude y ChatGPT |
| `idea/kit.js` | Movimientos listos: correr, saltar, partículas, textos, cámara |
| `idea/guionista.js` | Lo que se le pide a la IA y la corrección automática |
| `idea/ejemplo.js`, `idea/ejemplo2.js` | Ejemplos del dinosaurio y del avión |
| `idea/estilos.js` | Estilos de dibujo y duraciones de las ideas |
| `directo.js` | El dueño crea videos desde su equipo, sin servidor |
| `idea/exportar.js` | Crea el MP4 en el equipo |
| `promo.js`, `analizar.js` | Promocionar un sistema |
| `video/musica.js` | Música y efectos originales |
| `motor/grabar.mjs` | Graba el sistema y arma el video en GitHub Actions |
| `servidor/worker.js` | Servidor de Cloudflare (ver `servidor/LEEME.md`) |
