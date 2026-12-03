import worker from '../worker.js';
import { createD1 } from './d1-shim.mjs';

export const ORIGIN = 'https://koa-hub.com';
export function setup(extra = {}) {
  const env = { DB: createD1(), ASSETS: { fetch: async () => new Response('asset') }, ...extra };
  // Cliente con su propia cookie, como un navegador.
  const client = () => {
    let cookie = '';
    const call = async (path, method = 'GET', body, headers = {}) => {
      const res = await worker.fetch(new Request(`${ORIGIN}/wellness/api/${path}`, {
        method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
        headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }), ...headers },
      }), env);
      const set = res.headers.get('Set-Cookie');
      if (set) cookie = set.split(';')[0];
      return { status: res.status, set, data: await res.json() };
    };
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
