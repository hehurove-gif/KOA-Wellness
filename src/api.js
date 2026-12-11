// Router de /api/*.
import { json, HttpError } from './http.js';
import { register, login, logout, currentUser } from './auth.js';
import { google, config } from './google.js';
import * as account from './account.js';
import * as live from './live.js';
import { audit, recent } from './audit.js';
import * as posts from './posts.js';
import * as tickets from './tickets.js';

// [método, ruta, manejador, acceso]
// Acceso: (nada) público · 'optional' y 'session' aceptan un JWT vigente (solo lectura) · 'user' y 'admin' consultan la sesión en D1.
const ROUTES = [
  ['GET', /^\/api\/posts$/, posts.listPublic],
  ['POST', /^\/api\/register$/, register],
  ['POST', /^\/api\/login$/, login],
  ['POST', /^\/api\/google$/, google],
  ['GET', /^\/api\/config$/, config],
  ['POST', /^\/api\/logout$/, logout],
  ['GET', /^\/api\/me$/, ({ user }) => json(200, { user: user && { email: user.email, name: user.name, role: user.role, verified: !!user.verified } }), 'optional'],
  ['GET', /^\/api\/account$/, account.account, 'user'],
  ['POST', /^\/api\/account\/profile$/, account.updateProfile, 'user'],
  ['POST', /^\/api\/account\/delete$/, account.deleteAccount, 'user'],
  ['POST', /^\/api\/account\/logout-all$/, account.logoutAll, 'user'],
  ['POST', /^\/api\/account\/revoke-session$/, account.revokeSession, 'user'],
  ['POST', /^\/api\/password\/change$/, account.changePassword, 'user'],
  ['POST', /^\/api\/password\/forgot$/, account.forgot],
  ['POST', /^\/api\/password\/reset$/, account.reset],
  ['POST', /^\/api\/verify$/, account.verifyEmail],
  ['POST', /^\/api\/verify\/send$/, account.resendVerification, 'user'],
  ['GET', /^\/api\/live$/, live.connect, 'optional'],
  ['POST', /^\/api\/checkout$/, tickets.checkout, 'user'],
  ['GET', /^\/api\/tickets$/, tickets.mine, 'session'],
  ['POST', /^\/api\/stripe-webhook$/, tickets.webhook], // autenticado por firma
  ['GET', /^\/api\/admin\/audit$/, recent, 'admin'],
  ['GET', /^\/api\/admin\/posts\/([\w-]+)\/registrations$/, tickets.attendees, 'admin'],
  ['POST', /^\/api\/admin\/checkin$/, tickets.checkin, 'admin'],
  ['GET', /^\/api\/admin\/posts$/, posts.listAll, 'admin'],
  ['POST', /^\/api\/admin\/posts$/, posts.create, 'admin'],
  ['PUT', /^\/api\/admin\/posts\/([\w-]+)$/, posts.update, 'admin'],
  ['DELETE', /^\/api\/admin\/posts\/([\w-]+)$/, posts.remove, 'admin'],
];

export async function handleApi(request, env, base, ctx) {
  const url = new URL(request.url);
  const route = ROUTES.find(([m, re]) => m === request.method && re.test(url.pathname));
  if (!route) return json(404, { error: 'No encontrado.' });
  if (!env.DB) return json(503, { error: 'Esta sección estará disponible muy pronto.' });
  const [, re, handler, access] = route;
  let user = null;
  try {
    // CSRF: una petición que cambia datos —o abre un WebSocket— desde otro origen se rechaza.
    // Los navegadores siempre envían Origin en POST/PUT/DELETE y en WebSocket; Sec-Fetch-Site cubre el resto.
    const origin = request.headers.get('Origin');
    const site = request.headers.get('Sec-Fetch-Site');
    const upgrade = request.headers.get('Upgrade') === 'websocket';
    const mutates = request.method !== 'GET';
    if ((mutates || upgrade) && ((origin && origin !== url.origin) || (!origin && site && !['same-origin', 'none'].includes(site)) || (upgrade && !origin))) {
      throw new HttpError(403, 'Origen no permitido.');
    }
    user = access ? await currentUser(request, env, base, { strict: access === 'user' || access === 'admin' }) : null;
    if (access && access !== 'optional' && !user) throw new HttpError(401, 'Inicia sesión.');
    if (access === 'admin' && user.role !== 'admin') throw new HttpError(403, 'No tienes permiso.');
    const response = await handler({ request, env, base, ctx, user, params: url.pathname.match(re).slice(1) });
    if (user?.setCookies?.length && response.status !== 101) for (const c of user.setCookies) response.headers.append('Set-Cookie', c);
    return response;
  } catch (error) {
    const response = error instanceof HttpError ? json(error.status, { error: error.message }) : (console.error('api:', url.pathname, error?.message), json(500, { error: 'Algo salió mal. Intenta de nuevo.' }));
    // Accesos denegados y límites superados quedan en la bitácora (A09).
    if (error instanceof HttpError) {
      const what = `${request.method} ${url.pathname}`;
      if (error.status === 403 && /Origen/.test(error.message)) await audit(env, request, 'csrf_blocked', user?.id ?? null, what);
      else if (error.status === 429) await audit(env, request, 'rate_limited', user?.id ?? null, what);
      else if ([401, 403].includes(error.status) && access) await audit(env, request, 'access_denied', user?.id ?? null, what);
    }
    return response;
  }
}
