// Sirve el sitio también en koa-hub.com/wellness/ : quita ese prefijo antes de buscar el archivo.
// Fuera de /wellness (p. ej. en *.workers.dev) las peticiones pasan sin cambios.
import { handleApi } from './src/api.js';

const PREFIX = /^\/wellness(?=\/|$)/i;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const prefix = PREFIX.exec(url.pathname)?.[0];
    const serve = (req, base) => (new URL(req.url).pathname.startsWith('/api/') ? handleApi(req, env, base) : env.ASSETS.fetch(req));
    if (!prefix) return serve(request, '');

    // /wellness (sin diagonal) -> /wellness/ para que styles.css y app.js resuelvan dentro de la carpeta.
    if (url.pathname === prefix) {
      url.pathname = '/wellness/';
      return Response.redirect(url.toString(), 301);
    }

    url.pathname = url.pathname.slice(prefix.length);
    const response = await serve(new Request(url, request), prefix);

    const location = response.headers.get('Location');
    if (!location || !location.startsWith('/') || location.startsWith('//')) return response;
    const headers = new Headers(response.headers);
    headers.set('Location', prefix + location);
    return new Response(response.body, { status: response.status, headers });
  },
};
