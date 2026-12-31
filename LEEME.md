# Claqueta

Crea videos MP4 gratis de tres formas:

- **Desde una idea:** la IA escribe una animación, cambias sus piezas por tus imágenes y el video se crea en el propio teléfono o PC. No usa servidor.
- **Desde un guion:** la IA reparte el guion en escenas, busca fotos y clips en Pexels y Pixabay, y cada cosa aparece al decir su palabra en la narración. Tampoco usa servidor.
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
| `guion/texto.js`, `guion/oido.js` | Segundo exacto de cada palabra (Whisper en el navegador; si falla, por pausas) |
| `guion/director.js` | Lo que se le pide a la IA para armar escenas y dibujos |
| `guion/bancos.js` | Pexels y Pixabay |
| `guion/pintor.js`, `guion/mezcla.js` | Dibuja cada cuadro y mezcla voz, música y efectos |
| `guion/transcribir.js` | Whisper (transformers.js, desde jsDelivr) |
| `guion/grabadora.js` | Graba la narración con el guion en pantalla |
| `apk.js`, `android/` | App de Android: muestra esta web y le da micrófono, guardado y actualizaciones |
| `app/` | APK publicado y su número de versión |
| `lib/origen/clips.js` | Fuente de `lib/clips.js` |
| `directo.js` | El dueño crea videos desde su equipo, sin servidor |
| `idea/exportar.js` | Crea el MP4 en el equipo |
| `promo.js`, `analizar.js` | Promocionar un sistema |
| `video/musica.js` | Música y efectos originales |
| `motor/grabar.mjs` | Graba el sistema y arma el video en GitHub Actions |
| `servidor/worker.js` | Servidor de Cloudflare (ver `servidor/LEEME.md`) |

## Volver a compilar `lib/clips.js`

```
npm i mediabunny@1.66.8 esbuild
npx esbuild clips.js --bundle --minify --format=esm --outfile=../clips.js
```

## App de Android

Los cambios de la web llegan solos a la app. Solo hace falta un APK nuevo si cambia `android/`: sube `version` en `app/version.json`, compila con la rama `android` de `claqueta-videos` (ahí está la firma) y copia el resultado a `app/Claqueta.apk`. La app avisa «Nueva versión disponible».
