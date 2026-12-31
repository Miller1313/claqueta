# Servidor de Claqueta (Cloudflare, gratis)

Guarda la clave de GitHub para que los invitados no la vean. Solo hace falta para «Promocionar un sistema».

1. En dash.cloudflare.com: **Workers & Pages → Create → Worker**. Nombre: `claqueta`. Pulsa **Deploy**.
2. **Edit code**: borra todo, pega el contenido de `worker.js` y pulsa **Deploy**.
3. **Settings → Variables and Secrets**, agrega dos de tipo **Secret**:
   - `GITHUB_TOKEN`: clave de GitHub con *Contents: Read and write* solo en `claqueta-videos`.
   - `CLAVE_DUENO`: una contraseña que inventes, de 16 caracteres o más.
4. Abre `https://claqueta.TU-SUBDOMINIO.workers.dev`: debe decir `"listo":true`.
5. Si tu subdominio no es `actnetwork`, corrige la dirección en `config.js`.

## Invitar personas

Abre la web terminada en `#admin`, entra con `CLAVE_DUENO` y crea una invitación para cada persona. Cada una ve solo sus videos y puede crear 8 al día (`LIMITE_DIARIO`).
