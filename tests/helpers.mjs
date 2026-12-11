import worker from '../worker.js';
import { createD1 } from './d1-shim.mjs';

export const ORIGIN = 'https://koa-hub.com';
export const SECRET = 'prueba-secreto-de-sesion-con-mas-de-32-caracteres';
export function setup(extra = {}) {
  const env = { DB: createD1(), ASSETS: { fetch: async () => new Response('asset') }, SESSION_SECRET: SECRET, PWNED_CHECK: 'off', ...extra };
  // Cliente con su propio frasco de cookies, como un navegador (nombre → valor; Max-Age=0 la borra).
  const client = () => {
    const jar = new Map();
    const call = async (path, method = 'GET', body, headers = {}) => {
      // register/google exigen aceptar Términos y Aviso: las pruebas lo aceptan salvo que digan lo contrario (accept explícito).
      if (method === 'POST' && (path === 'register' || path === 'google') && body && typeof body === 'object' && !('accept' in body)) body = { ...body, accept: true };
      const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
      const res = await worker.fetch(new Request(`${ORIGIN}/wellness/api/${path}`, {
        method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
        headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }), ...headers },
      }), env);
      const sets = res.headers.getSetCookie();
      for (const c of sets) { const [pair, ...attrs] = c.split('; '); const [k, v] = [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)]; if (attrs.includes('Max-Age=0')) jar.delete(k); else jar.set(k, v); }
      return { status: res.status, set: sets.join(', ') || null, sets, jar, headers: res.headers, data: await res.json().catch(() => null) };
    };
    call.jar = jar;
    return call;
  };
  const account = async (email) => {
    const c = client();
    await c('register', 'POST', { name: 'Persona', email, password: 'secreto123' });
    return c;
  };
  const admin = async () => {
    const c = await account('admin@koa.mx');
    env.DB.raw.prepare("UPDATE users SET role='admin' WHERE email='admin@koa.mx'").run();
    return c;
  };
  return { env, client, account, admin };
}
export const POST = { type: 'curso', title: 'Respiración', description: 'd', starts_at: '2099-04-01T10:00', location: 'CDMX', price: 50000, image_url: '', access_info: 'link-secreto', published: true };
