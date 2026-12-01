# KOA Wellness

Sitio estático (`public/`) en un Cloudflare Worker. `worker.js` permite servirlo en `koa-hub.com/wellness/`.

## Conectar koa-hub.com/wellness

1. En la cuenta de Cloudflare donde está la zona `koa-hub.com`: *Workers & Pages → Create → Import a repository* → este repo, con el nombre `koa-wellness` (Deploy command: `npx wrangler deploy`).
2. Comprueba el sitio en su URL `workers.dev`.
3. En `wrangler.jsonc`, descomenta `routes` (y agrega la coma indicada). Haz commit y push.
4. Abre `https://koa-hub.com/wellness/`.

La ruta tiene prioridad sobre el Custom Domain de `koa-home`; no hace falta cambiar ese repo. Las rutas distinguen mayúsculas: si se necesita otra variante (p. ej. `/WELLNESS`), agrégala a `routes`.
