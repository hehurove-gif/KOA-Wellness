// Fase 4 — conferencias en el panel y acceso con Google. Se simula a Google: llaves RSA propias y fetch de sus certificados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, POST } from './helpers.mjs';

const CID = 'cliente-123.apps.googleusercontent.com';
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const newKey = () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const good = await newKey();
const rogue = await newKey();
const jwk = { ...(await crypto.subtle.exportKey('jwk', good.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
let certFetches = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, ...rest) => (String(url).startsWith('https://www.googleapis.com/oauth2/v3/certs')
  ? (certFetches++, new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'Content-Type': 'application/json' } }))
  : realFetch(url, ...rest));

export async function idToken(claims = {}, { key = good, kid = 'k1', alg = 'RS256' } = {}) {
  const h = b64u(JSON.stringify({ alg, kid, typ: 'JWT' }));
  const p = b64u(JSON.stringify({ iss: 'https://accounts.google.com', aud: CID, sub: 'g-1', email: 'ana@gmail.com', email_verified: true, name: 'Ana Pérez', exp: Math.floor(Date.now() / 1000) + 3600, ...claims }));
  const sig = alg === 'none' ? '' : b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.privateKey, new TextEncoder().encode(`${h}.${p}`)));
  return `${h}.${p}.${sig}`;
}
const env = () => setup({ GOOGLE_CLIENT_ID: CID, ADMIN_EMAILS: 'Jefe@koa.mx, otra@x.com' });
const users = (s) => s.env.DB.raw.prepare('SELECT * FROM users').all();

test('G1 Google crea la cuenta (cliente), inicia sesión y un segundo ingreso no duplica', async () => {
  const s = env(); const c = s.client();
  const r = await c('google', 'POST', { credential: await idToken() });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.user, { email: 'ana@gmail.com', name: 'Ana Pérez', role: 'client', verified: true });
  assert.match(r.set, /HttpOnly; SameSite=Lax/);
  assert.equal((await c('me')).data.user.email, 'ana@gmail.com');
  await c('logout', 'POST', {});
  assert.equal((await s.client()('google', 'POST', { credential: await idToken() })).status, 200);
  assert.equal(users(s).length, 1);
  assert.equal(users(s)[0].google_sub, 'g-1');
});

test('G2 ADMIN_EMAILS convierte en administrador (sin importar mayúsculas); los demás no', async () => {
  const s = env();
  const a = await s.client()('google', 'POST', { credential: await idToken({ sub: 'g-2', email: 'JEFE@koa.mx', name: 'Jefa' }) });
  assert.equal(a.data.user.role, 'admin');
  const n = await s.client()('google', 'POST', { credential: await idToken({ sub: 'g-3', email: 'nadie@koa.mx' }) });
  assert.equal(n.data.user.role, 'client');
  const c = s.client();
  await c('google', 'POST', { credential: await idToken({ sub: 'g-2', email: 'jefe@koa.mx' }) });
  assert.equal((await c('admin/posts')).status, 200);
});

test('G3 vincula una cuenta de correo existente, invalida su contraseña y sus sesiones', async () => {
  const s = env();
  const viejo = s.client();
  await viejo('register', 'POST', { name: 'Intruso', email: 'ana@gmail.com', password: 'secreto123' });
  assert.equal((await viejo('me')).data.user.email, 'ana@gmail.com');
  const r = await s.client()('google', 'POST', { credential: await idToken() });
  assert.equal(r.status, 200);
  assert.equal(users(s).length, 1);
  assert.equal((await viejo('account')).status, 401, 'la sesión anterior se cierra (rutas estrictas, al instante)');
  assert.equal((await s.client()('login', 'POST', { email: 'ana@gmail.com', password: 'secreto123' })).status, 401);
});

test('G4 rechaza tokens inválidos y no crea cuentas', async () => {
  const s = env(); const c = s.client();
  const now = Math.floor(Date.now() / 1000);
  const bad = {
    'audiencia ajena': await idToken({ aud: 'otro-cliente' }),
    'vencido': await idToken({ exp: now - 600 }),
    'emisor falso': await idToken({ iss: 'https://evil.example' }),
    'correo sin verificar': await idToken({ email_verified: false }),
    'firma de otra llave': await idToken({}, { key: rogue }),
    'alg none': await idToken({}, { alg: 'none' }),
    'llave desconocida': await idToken({}, { kid: 'nueva' }),
    'basura': 'no.es.jwt',
  };
  const tampered = (await idToken()).split('.');
  tampered[1] = b64u(JSON.stringify({ iss: 'https://accounts.google.com', aud: CID, sub: 'g-9', email: 'admin@koa.mx', email_verified: true, exp: now + 3600 }));
  bad['payload alterado'] = tampered.join('.');
  for (const [why, credential] of Object.entries(bad)) assert.equal((await c('google', 'POST', { credential })).status, 401, why);
  assert.equal((await c('google', 'POST', {})).status, 401);
  assert.equal(users(s).length, 0);
});

test('G5 sin GOOGLE_CLIENT_ID: /config lo dice y /google responde 503', async () => {
  const s = setup();
  assert.equal((await s.client()('config')).data.googleClientId, null);
  assert.equal((await s.client()('google', 'POST', { credential: await idToken() })).status, 503);
  assert.equal((await env().client()('config')).data.googleClientId, CID);
});

test('G6 una cuenta solo-Google no entra con contraseña y el correo no se puede registrar de nuevo', async () => {
  const s = env();
  await s.client()('google', 'POST', { credential: await idToken() });
  for (const password of ['!google', 'cualquier-clave', '']) assert.equal((await s.client()('login', 'POST', { email: 'ana@gmail.com', password })).status, 401);
  assert.equal((await s.client()('register', 'POST', { name: 'Otra', email: 'ana@gmail.com', password: 'secreto123' })).status, 409);
});

test('G7 freno de intentos y Origin ajeno', async () => {
  const s = env(); const c = s.client();
  let last;
  for (let i = 0; i < 32; i++) last = await c('google', 'POST', { credential: 'x.y.z' });
  assert.equal(last.status, 429);
  assert.equal((await s.client()('google', 'POST', { credential: await idToken() }, { Origin: 'https://evil.example' })).status, 403);
});

test('G8 las llaves de Google se guardan en memoria (no se piden en cada ingreso)', async () => {
  const s = env(); const before = certFetches;
  for (let i = 0; i < 3; i++) await s.client()('google', 'POST', { credential: await idToken({ sub: 'g-c' + i, email: `c${i}@x.com` }) });
  assert.ok(certFetches - before <= 1);
});

test('C1 conferencia: se guarda con ponente y modalidad y se publica con esos datos', async () => {
  const s = env(); const admin = await s.admin();
  const body = { ...POST, type: 'platica', title: 'Salud 360: dormir mejor', speaker: 'Dra. Lucía Mora', modality: 'hibrida' };
  const { status, data } = await admin('admin/posts', 'POST', body);
  assert.equal(status, 201);
  const pub = (await s.client()('posts')).data.posts[0];
  assert.equal(pub.type, 'platica'); assert.equal(pub.speaker, 'Dra. Lucía Mora'); assert.equal(pub.modality, 'hibrida');
  assert.ok(!('access_info' in pub), 'el acceso privado no sale en lo público');
  assert.equal((await admin(`admin/posts/${data.id}`, 'PUT', { ...body, speaker: 'Dr. Raúl', modality: 'en_linea' })).status, 200);
  assert.equal((await s.client()('posts')).data.posts[0].modality, 'en_linea');
});

test('C2 validaciones de conferencia y permisos', async () => {
  const s = env(); const admin = await s.admin();
  assert.equal((await admin('admin/posts', 'POST', { ...POST, modality: 'telepatía' })).status, 422);
  assert.equal((await admin('admin/posts', 'POST', { ...POST, speaker: 'x'.repeat(161) })).status, 422);
  assert.equal((await admin('admin/posts', 'POST', { ...POST })).status, 201, 'sin ponente ni modalidad sigue siendo válido');
  const cliente = await s.account('cliente@x.com');
  assert.equal((await cliente('admin/posts', 'POST', { ...POST, type: 'platica' })).status, 403);
  assert.equal((await s.client()('admin/posts', 'POST', { ...POST })).status, 401);
});
