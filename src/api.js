// Router de /api/*.
import { json, HttpError } from './http.js';
import { register, login, logout, currentUser } from './auth.js';
import { google, config } from './google.js';
import * as posts from './posts.js';
import * as tickets from './tickets.js';

// [método, ruta, manejador, acceso]
const ROUTES = [
  ['GET', /^\/api\/posts$/, posts.listPublic],
  ['POST', /^\/api\/register$/, register],
  ['POST', /^\/api\/login$/, login],
  ['POST', /^\/api\/google$/, google],
  ['GET', /^\/api\/config$/, config],
  ['POST', /^\/api\/logout$/, logout],
  ['GET', /^\/api\/me$/, ({ user }) => json(200, { user: user && { email: user.email, name: user.name, role: user.role } }), 'optional'],
  ['POST', /^\/api\/checkout$/, tickets.checkout, 'user'],
  ['GET', /^\/api\/tickets$/, tickets.mine, 'user'],
  ['POST', /^\/api\/stripe-webhook$/, tickets.webhook], // autenticado por firma
  ['GET', /^\/api\/admin\/posts\/([\w-]+)\/registrations$/, tickets.attendees, 'admin'],
  ['POST', /^\/api\/admin\/checkin$/, tickets.checkin, 'admin'],
  ['GET', /^\/api\/admin\/posts$/, posts.listAll, 'admin'],
  ['POST', /^\/api\/admin\/posts$/, posts.create, 'admin'],
  ['PUT', /^\/api\/admin\/posts\/([\w-]+)$/, posts.update, 'admin'],
  ['DELETE', /^\/api\/admin\/posts\/([\w-]+)$/, posts.remove, 'admin'],
];

export async function handleApi(request, env, base) {
  const url = new URL(request.url);
  const route = ROUTES.find(([m, re]) => m === request.method && re.test(url.pathname));
  if (!route) return json(404, { error: 'No encontrado.' });
  if (!env.DB) return json(503, { error: 'Esta sección estará disponible muy pronto.' });
  const [, re, handler, access] = route;
  try {
    // CSRF: una petición que cambia datos desde otro origen se rechaza.
    const origin = request.headers.get('Origin');
    if (request.method !== 'GET' && origin && origin !== url.origin) throw new HttpError(403, 'Origen no permitido.');
    const user = access ? await currentUser(request, env) : null;
    if (access && access !== 'optional' && !user) throw new HttpError(401, 'Inicia sesión.');
    if (access === 'admin' && user.role !== 'admin') throw new HttpError(403, 'No tienes permiso.');
    return await handler({ request, env, base, user, params: url.pathname.match(re).slice(1) });
  } catch (error) {
    if (error instanceof HttpError) return json(error.status, { error: error.message });
    console.error('api:', url.pathname, error?.message);
    return json(500, { error: 'Algo salió mal. Intenta de nuevo.' });
  }
}
