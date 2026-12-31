# Claqueta

Convierte el código de un sistema en un video promocional (MP4) con sus pantallas reales.

- **Esta carpeta** es la web y el motor. Repositorio público `claqueta`, publicado con GitHub Pages.
- **`claqueta-videos`** es un repositorio **privado** donde se guarda el código que subes y se crean los videos.

No usa Firebase ni Netlify.

## Puesta en marcha

1. Crea en GitHub el repositorio público `claqueta` y sube aquí estos archivos.
2. Settings → Pages → Source: *Deploy from a branch* → rama `main`, carpeta `/ (root)`.
3. Crea el repositorio **privado** `claqueta-videos` y sube la carpeta `.github` que viene en `claqueta-videos`.
4. Abre la web → **Conexión** → sigue los pasos para crear la clave de GitHub.
5. Opcional: agrega una clave gratis de Gemini para que la IA escriba el guion.

Si cambias el nombre del repositorio público o el usuario, corrige la línea `repository:` de `claqueta-videos/.github/workflows/video.yml`.

## Archivos

| Archivo | Qué hace |
|---|---|
| `index.html`, `estilo.css`, `app.js` | La web |
| `analizar.js` | Lee el código y arma el guion (Gemini o por reglas) |
| `github.js` | Sube el trabajo y trae el video |
| `video/compositor.html` | Diseño y animación: estilos elegante, tecnológico y enérgico |
| `video/musica.js` | Música y efectos originales |
| `video/plan.js` | Duraciones y medidas |
| `motor/grabar.mjs` | Abre el sistema en Chrome, lo graba y arma el MP4 |

Probar en la PC (Node, Chrome y ffmpeg): `npm install` y `node motor/grabar.mjs carpeta`, con `proyecto.json` y `entrada.zip` dentro.
