// Fase 5 — seguridad (OWASP Top 10:2025), sesiones con JWT, cuentas y canales en vivo. Ver docs/PLAN_PRUEBAS_FASE5_SEGURIDAD.md
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.js';
import { setup, POST, ORIGIN, SECRET } from './helpers.mjs';
import { signJwt } from '../src/jwt.js';
import { LiveHub } from '../src/live.js';

// --- Correo (Resend) y filtraciones (HIBP) simulados
const mails = [];
let pwned = null; // sufijo SHA-1 que "aparece en filtraciones"
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.startsWith('https://api.resend.com/emails')) { mails.push(JSON.parse(init.body)); return new Response('{"id":"x"}', { status: 200 }); }
  if (u.startsWith('https://api.pwnedpasswords.com/range/')) {
    if (pwned === 'down') throw new Error('sin red');
    return new Response(pwned ? `0000000000000000000000000000000000A:3\r\n${pwned}:42\r\n` : 'ABCDEF0123456789ABCDEF0123456789ABC:1\r\n');
  }
  return realFetch(url, init);
};
const MAIL = { RESEND_API_KEY: 'k', MAIL_FROM: 'KOA <no-reply@koa-hub.com>' };
const tokenFrom = (kind) => [...mails].reverse().map((m) => new RegExp(`${kind}=([0-9a-f]{64})`).exec(m.text)?.[1]).find(Boolean);
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const cookieOf = (c, name) => c.jar.get(name);
const audits = (s, event) => s.env.DB.raw.prepare('SELECT * FROM audit_log WHERE event = ?').all(event);
const call = (s, path, method, body, headers = {}) => s.client()(path, method, body, headers);

// ---------------------------------------------------------------- JWT y sesiones
test('J1 el login entrega JWT de 15 min y sesión opaca, ambos HttpOnly; el token de sesión no se guarda en claro', async () => {
  const s = setup(); const c = await s.account('a@x.com');
  assert.equal(c.jar.size, 2);
  const [, at] = [cookieOf(c, 'koaw_session'), cookieOf(c, 'koaw_at')];
  assert.equal(at.split('.').length, 3);
  const header = JSON.parse(Buffer.from(at.split('.')[0], 'base64url'));
  assert.deepEqual(header, { alg: 'HS256', typ: 'JWT' });
  const claims = JSON.parse(Buffer.from(at.split('.')[1], 'base64url'));
  assert.equal(claims.exp - claims.iat, 900);
  assert.ok(!('password_hash' in claims) && !JSON.stringify(claims).includes('hash'));
  const r = await call(s, 'login', 'POST', { email: 'a@x.com', password: 'secreto123' });
  assert.equal(r.sets.length, 2);
  for (const c2 of r.sets) assert.match(c2, /HttpOnly; SameSite=Lax; Max-Age=\d+; Secure/);
  assert.ok(!JSON.stringify(r.data).includes(cookieOf(c, 'koaw_session')));
  const stored = s.env.DB.raw.prepare('SELECT token_hash FROM sessions').all().map((x) => x.token_hash);
  assert.ok(!stored.includes(cookieOf(c, 'koaw_session')) && stored.every((h) => /^[0-9a-f]{64}$/.test(h)));
});

test('J2 JWT falsificados o inválidos se rechazan (alg none, firma ajena, payload alterado, vencido, aud/iss distintos)', async () => {
  const s = setup();
  const base = { sub: 'u1', email: 'x@x.com', name: 'X', role: 'admin', ver: 1, sid: 'abc' };
  const good = await signJwt(base, SECRET, 900);
  const forged = {
    'alg none': `${b64u({ alg: 'none', typ: 'JWT' })}.${good.split('.')[1]}.`,
    'alg RS256 declarado': `${b64u({ alg: 'RS256', typ: 'JWT' })}.${good.split('.')[1]}.${good.split('.')[2]}`,
    'otra llave': await signJwt(base, 'otra-llave-distinta-con-mas-de-32-caracteres!!', 900),
    'payload alterado': `${good.split('.')[0]}.${b64u({ ...JSON.parse(Buffer.from(good.split('.')[1], 'base64url')), role: 'admin', sub: 'otro' })}.${good.split('.')[2]}`,
    'vencido': await signJwt(base, SECRET, -10),
    'basura': 'a.b.c',
  };
  for (const [why, token] of Object.entries(forged)) {
    const r = await call(s, 'me', 'GET', undefined, { Cookie: `koaw_at=${token}` });
    assert.equal(r.data.user, null, why);
    assert.equal((await call(s, 'admin/posts', 'GET', undefined, { Cookie: `koaw_at=${token}` })).status, 401, why);
  }
  // el mismo token bien firmado sí identifica (solo lectura)
  assert.equal((await call(s, 'me', 'GET', undefined, { Cookie: `koaw_at=${good}` })).data.user.email, 'x@x.com');
  // y aun así no abre el panel: el rol y la sesión se confirman en la base de datos
  assert.equal((await call(s, 'admin/posts', 'GET', undefined, { Cookie: `koaw_at=${good}` })).status, 401);
});

test('J3 rutas de solo lectura aceptan el JWT; las que cambian datos exigen sesión viva en D1', async () => {
  const s = setup(); const c = await s.account('a@x.com');
  const jwtOnly = { Cookie: `koaw_at=${cookieOf(c, 'koaw_at')}` };
  assert.equal((await call(s, 'me', 'GET', undefined, jwtOnly)).data.user.email, 'a@x.com');
  assert.equal((await call(s, 'tickets', 'GET', undefined, jwtOnly)).status, 200);
  assert.equal((await call(s, 'checkout', 'POST', { postId: 'x' }, jwtOnly)).status, 401);
  assert.equal((await call(s, 'account', 'GET', undefined, jwtOnly)).status, 401);
});

test('J4 cerrar sesión revoca al instante en rutas estrictas y borra ambas cookies', async () => {
  const s = setup(); const c = await s.account('a@x.com');
  assert.equal((await c('account')).status, 200);
  const stolen = { Cookie: [...c.jar].map(([k, v]) => `${k}=${v}`).join('; ') };
  const out = await c('logout', 'POST', {});
  assert.equal(out.sets.length, 2); assert.equal(c.jar.size, 0);
  assert.equal((await call(s, 'account', 'GET', undefined, stolen)).status, 401, 'la cookie robada ya no sirve');
  assert.equal(s.env.DB.raw.prepare('SELECT COUNT(*) n FROM sessions').get().n, 0);
});

test('J5 el rol manda lo que dice la base: ascender renueva el JWT; degradar corta el panel de inmediato', async () => {
  const s = setup(); const c = await s.account('a@x.com');
  assert.equal((await c('admin/posts')).status, 403);
  s.env.DB.raw.prepare("UPDATE users SET role='admin'").run();
  const r = await c('admin/posts');
  assert.equal(r.status, 200);
  assert.ok(r.sets.some((x) => x.startsWith('koaw_at=')), 'se emitió un JWT nuevo con el rol actualizado');
  assert.equal((await c('me')).data.user.role, 'admin');
  s.env.DB.raw.prepare("UPDATE users SET role='client'").run();
  assert.equal((await c('admin/posts')).status, 403);
});

test('J6 JWT vencido + sesión válida: se renueva solo; sin sesión no hay acceso', async () => {
  const s = setup(); const c = await s.account('a@x.com');
  const expired = await signJwt({ sub: 'x' }, SECRET, -5);
  const r = await call(s, 'account', 'GET', undefined, { Cookie: `koaw_session=${cookieOf(c, 'koaw_session')}; koaw_at=${expired}` });
  assert.equal(r.status, 200);
  assert.ok(r.sets.some((x) => x.startsWith('koaw_at=') && !x.startsWith('koaw_at=;')));
});

test('J7 sin SESSION_SECRET no se abren sesiones (falla cerrado)', async () => {
  const s = setup({ SESSION_SECRET: undefined });
  assert.equal((await call(s, 'register', 'POST', { name: 'Ana', email: 'a@x.com', password: 'secreto123' })).status, 503);
  const short = setup({ SESSION_SECRET: 'corto' });
  assert.equal((await call(short, 'register', 'POST', { name: 'Ana', email: 'b@x.com', password: 'secreto123' })).status, 503);
  assert.equal(s.env.DB.raw.prepare('SELECT COUNT(*) n FROM sessions').get().n, 0);
});

test('J8 rotación de llave: SESSION_SECRET_PREVIOUS sigue validando JWT emitidos antes del cambio', async () => {
  const OLD = 'llave-anterior-con-mas-de-treinta-y-dos-caracteres';
  const s = setup({ SESSION_SECRET: 'llave-nueva-con-mas-de-treinta-y-dos-caracteres!', SESSION_SECRET_PREVIOUS: OLD });
  const t = await signJwt({ sub: 'u', email: 'o@x.com', name: 'O', role: 'client', ver: 0, sid: 's' }, OLD, 900);
  assert.equal((await call(s, 'me', 'GET', undefined, { Cookie: `koaw_at=${t}` })).data.user.email, 'o@x.com');
  const s2 = setup({ SESSION_SECRET: 'llave-nueva-con-mas-de-treinta-y-dos-caracteres!' });
  assert.equal((await call(s2, 'me', 'GET', undefined, { Cookie: `koaw_at=${t}` })).data.user, null);
});

// ---------------------------------------------------------------- Contraseñas y cuentas
test('P1 política: largo, comunes, correo dentro de la clave, repetidas', async () => {
  const s = setup(); const c = s.client();
  const bad = ['corta1', 'password123', 'aaaaaaaaaaaa', 'qwerty123', 'koawellness1', 'x'.repeat(129), 'sofia.ramirez1'];
  for (const password of bad) assert.equal((await c('register', 'POST', { name: 'Persona', email: 'sofia.ramirez@x.com', password })).status, 422, password);
  assert.equal((await c('register', 'POST', { name: 'Persona', email: 'sofia.ramirez@x.com', password: 'una frase larga y rara' })).status, 201);
});

test('P2 contraseñas filtradas (HIBP con k-anonimato): se rechazan; si el servicio cae, no se bloquea', async () => {
  const s = setup({ PWNED_CHECK: undefined });
  const sha1 = (await crypto.subtle.digest('SHA-1', new TextEncoder().encode('mi-clave-filtrada-9'))); 
  const hex = [...new Uint8Array(sha1)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  pwned = hex.slice(5);
  assert.equal((await call(s, 'register', 'POST', { name: 'Ana', email: 'a@x.com', password: 'mi-clave-filtrada-9' })).status, 422);
  assert.equal((await call(s, 'register', 'POST', { name: 'Ana', email: 'a@x.com', password: 'otra-clave-nunca-vista-1' })).status, 201);
  pwned = 'down';
  assert.equal((await call(s, 'register', 'POST', { name: 'Bea', email: 'b@x.com', password: 'mi-clave-filtrada-9' })).status, 201);
  pwned = null;
});

test('P3 cambiar contraseña: exige la actual, cierra las demás sesiones y conserva esta', async () => {
  const s = setup(); const a = await s.account('a@x.com');
  const otra = s.client(); await otra('login', 'POST', { email: 'a@x.com', password: 'secreto123' });
  assert.equal((await a('password/change', 'POST', { current: 'mala', password: 'nueva-clave-larga-1' })).status, 403);
  assert.equal((await a('password/change', 'POST', { current: 'secreto123', password: 'corta' })).status, 422);
  assert.equal((await a('password/change', 'POST', { current: 'secreto123', password: 'nueva-clave-larga-1' })).status, 200);
  assert.equal((await a('account')).status, 200, 'esta sesión sigue');
  assert.equal((await otra('account')).status, 401, 'la otra se cerró');
  assert.equal((await call(s, 'login', 'POST', { email: 'a@x.com', password: 'secreto123' })).status, 401);
  assert.equal((await call(s, 'login', 'POST', { email: 'a@x.com', password: 'nueva-clave-larga-1' })).status, 200);
  assert.equal(audits(s, 'password_change').length, 1);
});

test('P4 recuperar contraseña: respuesta idéntica exista o no el correo; token de un solo uso con vencimiento', async () => {
  mails.length = 0;
  const s = setup(MAIL); const a = await s.account('a@x.com'); const otra = s.client();
  await otra('login', 'POST', { email: 'a@x.com', password: 'secreto123' });
  mails.length = 0; // descarta el correo de verificación del registro
  const r1 = await call(s, 'password/forgot', 'POST', { email: 'a@x.com' });
  const r2 = await call(s, 'password/forgot', 'POST', { email: 'nadie@x.com' });
  assert.deepEqual([r1.status, r1.data], [r2.status, r2.data]);
  assert.equal(mails.filter((m) => m.to[0] === 'a@x.com').length, 1);
  assert.equal(mails.filter((m) => m.to[0] === 'nadie@x.com').length, 0);
  const token = tokenFrom('reset');
  assert.ok(token);
  const stored = s.env.DB.raw.prepare('SELECT token_hash FROM account_tokens').all();
  assert.ok(!stored.some((t) => t.token_hash === token), 'solo se guarda el hash');
  assert.equal((await call(s, 'password/reset', 'POST', { token, password: 'corta' })).status, 422);
  assert.equal((await call(s, 'password/reset', 'POST', { token, password: 'clave-nueva-recuperada-1' })).status, 200, 'una clave débil no gasta el enlace');
  assert.equal((await call(s, 'password/reset', 'POST', { token, password: 'otra-clave-recuperada-2' })).status, 400, 'un solo uso');
  assert.equal((await a('account')).status, 401); assert.equal((await otra('account')).status, 401); // todas las sesiones cerradas
  assert.equal((await call(s, 'login', 'POST', { email: 'a@x.com', password: 'clave-nueva-recuperada-1' })).status, 200);
  assert.equal(s.env.DB.raw.prepare("SELECT email_verified v FROM users WHERE email='a@x.com'").get().v, 1);
  await call(s, 'password/forgot', 'POST', { email: 'a@x.com' });
  s.env.DB.raw.prepare('UPDATE account_tokens SET expires_at = 1').run();
  assert.equal((await call(s, 'password/reset', 'POST', { token: tokenFrom('reset'), password: 'clave-nueva-recuperada-3' })).status, 400, 'vencido');
  assert.equal((await call(s, 'password/reset', 'POST', { token: 'no-es-un-token', password: 'clave-nueva-recuperada-3' })).status, 400);
});

test('P5 recuperación: freno por correo y por IP; sin proveedor de correo responde 503', async () => {
  mails.length = 0;
  const s = setup(MAIL);
  let last; for (let i = 0; i < 5; i++) last = await call(s, 'password/forgot', 'POST', { email: 'a@x.com' });
  assert.equal(last.status, 429);
  assert.equal((await call(setup(), 'password/forgot', 'POST', { email: 'a@x.com' })).status, 503);
});

test('P6 verificar correo: el registro envía el enlace, se consume una vez y el JWT se actualiza', async () => {
  mails.length = 0;
  const s = setup(MAIL); const c = await s.account('a@x.com');
  assert.equal((await c('me')).data.user.verified, false);
  const token = tokenFrom('verificar');
  assert.ok(token);
  assert.equal((await call(s, 'verify', 'POST', { token })).status, 200);
  assert.equal((await call(s, 'verify', 'POST', { token })).status, 400);
  assert.equal((await c('account')).data.user.verified, true);
  assert.equal((await c('me')).data.user.verified, true, 'el JWT se renovó con el dato nuevo');
  assert.equal((await c('verify/send', 'POST', {})).status, 200, 'ya verificado: no hace nada');
  const u = await s.account('b@x.com');
  for (let i = 0; i < 5; i++) await u('verify/send', 'POST', {});
  assert.equal((await u('verify/send', 'POST', {})).status, 429);
});

test('P7 sesiones activas: se listan, se revoca otra (no la actual) y "cerrar en todos lados" las borra', async () => {
  const s = setup(); const a = await s.account('a@x.com');
  const b = s.client(); await b('login', 'POST', { email: 'a@x.com', password: 'secreto123' });
  const { sessions } = (await a('account')).data;
  assert.equal(sessions.length, 2);
  const mine = sessions.find((x) => x.current); const other = sessions.find((x) => !x.current);
  assert.equal((await a('account/revoke-session', 'POST', { id: mine.id })).status, 422);
  assert.equal((await a('account/revoke-session', 'POST', { id: other.id })).status, 200);
  assert.equal((await b('account')).status, 401);
  const c = s.client(); await c('login', 'POST', { email: 'a@x.com', password: 'secreto123' });
  assert.equal((await a('account/logout-all', 'POST', {})).status, 200);
  assert.equal((await c('account')).status, 401); assert.equal(a.jar.size, 0);
});

test('P8 baja de cuenta: pide correo (y contraseña), anonimiza, conserva boletos, libera el correo', async () => {
  const s = setup(); const admin = await s.admin(); const c = await s.account('a@x.com');
  const id = (await admin('admin/posts', 'POST', { ...POST, price: 0 })).data.id;
  await c('checkout', 'POST', { postId: id });
  assert.equal((await c('account/delete', 'POST', { confirm: 'otro@x.com', password: 'secreto123' })).status, 422);
  assert.equal((await c('account/delete', 'POST', { confirm: 'a@x.com', password: 'mala' })).status, 403);
  assert.equal((await c('account/delete', 'POST', { confirm: 'a@x.com', password: 'secreto123' })).status, 200);
  const u = s.env.DB.raw.prepare("SELECT * FROM users WHERE name = 'Cuenta eliminada'").get();
  assert.ok(u && !u.email.includes('a@x.com') && u.password_hash === '!' && u.google_sub === null);
  assert.equal(s.env.DB.raw.prepare('SELECT COUNT(*) n FROM registrations').get().n, 1);
  assert.equal(s.env.DB.raw.prepare('SELECT COUNT(*) n FROM sessions WHERE user_id = ?').get(u.id).n, 0);
  assert.equal((await call(s, 'login', 'POST', { email: 'a@x.com', password: 'secreto123' })).status, 401);
  assert.equal((await call(s, 'register', 'POST', { name: 'Ana', email: 'a@x.com', password: 'secreto123' })).status, 201);
  assert.equal((await admin('account/delete', 'POST', { confirm: 'admin@koa.mx', password: 'secreto123' })).status, 409, 'la única administración no se borra');
});

test('P9 perfil: cambiar nombre actualiza cuenta y JWT', async () => {
  const s = setup(); const c = await s.account('a@x.com');
  assert.equal((await c('account/profile', 'POST', { name: 'A' })).status, 422);
  assert.equal((await c('account/profile', 'POST', { name: 'Ana Nueva' })).status, 200);
  assert.equal((await c('account')).data.user.name, 'Ana Nueva');
  assert.equal((await c('me')).data.user.name, 'Ana Nueva');
});

// ---------------------------------------------------------------- Bitácora (A09)
test('A1 la bitácora registra accesos, fallos, denegaciones, límites y CSRF; no guarda secretos', async () => {
  const s = setup(); const c = await s.account('a@x.com');
  await call(s, 'login', 'POST', { email: 'a@x.com', password: 'mala-clave-1' });
  await c('admin/posts');                                            // cliente toca el panel → access_denied
  await call(s, 'login', 'POST', { email: 'a@x.com', password: 'secreto123' });
  await c('account/profile', 'POST', { name: 'Ana' }, { Origin: 'https://evil.example' }); // csrf
  for (let i = 0; i < 12; i++) await call(s, 'login', 'POST', { email: 'z@x.com', password: 'x' }); // rate limit
  for (const e of ['register', 'login_fail', 'login_ok', 'access_denied', 'csrf_blocked', 'rate_limited']) assert.ok(audits(s, e).length >= 1, e);
  const all = JSON.stringify(s.env.DB.raw.prepare('SELECT * FROM audit_log').all());
  assert.ok(!all.includes('secreto123') && !all.includes('mala-clave-1') && !all.includes(cookieOf(c, 'koaw_session')));
});

test('A2 /admin/audit solo para administración, lo más reciente primero', async () => {
  const s = setup(); const admin = await s.admin();
  assert.equal((await (await s.account('c@x.com'))('admin/audit')).status, 403);
  assert.equal((await s.client()('admin/audit')).status, 401);
  await admin('admin/posts', 'POST', POST);
  const { events } = (await admin('admin/audit')).data;
  assert.equal(events[0].event, 'post_create');
  assert.ok(events.every((e, i) => i === 0 || e.id < events[i - 1].id));
});

// ---------------------------------------------------------------- Cabeceras, CSRF y errores (A02, A01, A10)
test('S1 todas las respuestas llevan cabeceras de seguridad y una CSP sin unsafe-eval ni script inline', async () => {
  const s = setup();
  for (const url of [`${ORIGIN}/wellness/api/posts`, `${ORIGIN}/wellness/index.html`, `${ORIGIN}/api/nada`]) {
    const res = await worker.fetch(new Request(url), s.env);
    const csp = res.headers.get('Content-Security-Policy');
    assert.match(csp, /default-src 'self'/); assert.match(csp, /frame-ancestors 'none'/); assert.match(csp, /object-src 'none'/);
    assert.match(csp, /script-src 'self' https:\/\/accounts\.google\.com\/gsi\/client(;|$)/);
    assert.ok(!/unsafe-eval|script-src[^;]*unsafe-inline/.test(csp));
    assert.match(csp, /connect-src 'self' wss:\/\/koa-hub\.com/);
    assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff'); assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(res.headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
    assert.match(res.headers.get('Permissions-Policy'), /camera=\(self\)/);
    assert.match(res.headers.get('Strict-Transport-Security'), /max-age=31536000$/);
  }
  const http = await worker.fetch(new Request('http://localhost:8787/wellness/api/posts'), s.env);
  assert.ok(!http.headers.get('Strict-Transport-Security')); assert.match(http.headers.get('Content-Security-Policy'), /ws:\/\/localhost:8787/);
});

test('S2 CSRF: Origin ajeno o Sec-Fetch-Site cross-site se rechazan en POST; el mismo origen pasa', async () => {
  const s = setup(); const c = await s.account('a@x.com');
  assert.equal((await c('logout', 'POST', {}, { Origin: 'https://evil.example' })).status, 403);
  const d = await s.account('d@x.com');
  assert.equal((await d('logout', 'POST', {}, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await d('logout', 'POST', {}, { 'Sec-Fetch-Site': 'same-site' })).status, 403, 'otro subdominio tampoco');
  const e = await s.account('e@x.com');
  assert.equal((await e('logout', 'POST', {}, { Origin: ORIGIN, 'Sec-Fetch-Site': 'same-origin' })).status, 200);
});

test('S3 errores inesperados: respuesta genérica sin pila ni detalles; fallo de recursos falla cerrado', async () => {
  const s = setup(); const log = console.error; console.error = () => {};
  try {
    s.env.ASSETS = { fetch: async () => { throw new Error('SECRETO: /etc/passwd'); } };
    const page = await worker.fetch(new Request(`${ORIGIN}/wellness/index.html`), s.env);
    assert.equal(page.status, 500); const t = await page.text();
    assert.ok(!t.includes('SECRETO') && !t.includes('passwd')); assert.ok(page.headers.get('Content-Security-Policy'));
    s.env.DB = { prepare() { throw new Error('SQLITE_CORRUPT: tabla users'); } };
    const api = await call(s, 'posts');
    assert.equal(api.status, 500); assert.deepEqual(api.data, { error: 'Algo salió mal. Intenta de nuevo.' });
    assert.notEqual((await call(s, 'admin/posts')).status, 200, 'si la base falla, el panel no se abre');
  } finally { console.error = log; }
});

test('S4 cuerpos enormes (por Content-Length o reales) se rechazan; JSON inválido, 400', async () => {
  const s = setup();
  assert.equal((await call(s, 'login', 'POST', 'x'.repeat(30000), { 'Content-Type': 'application/json' })).status, 413);
  assert.equal((await call(s, 'login', 'POST', '{}', { 'Content-Type': 'application/json', 'Content-Length': '999999' })).status, 413);
  assert.equal((await call(s, 'login', 'POST', '{malo', { 'Content-Type': 'application/json' })).status, 400);
  assert.equal((await call(s, 'login', 'POST', '[]', { 'Content-Type': 'application/json' })).status, 400);
});

test('S5 inyección SQL y control de acceso entre cuentas (IDOR)', async () => {
  const s = setup(); const admin = await s.admin();
  const a = await s.account('a@x.com'); const b = await s.account('b@x.com');
  for (const email of ["' OR '1'='1", "a@x.com' --", 'a@x.com"; DROP TABLE users;--'])
    assert.equal((await call(s, 'login', 'POST', { email, password: 'secreto123' })).status, 401);
  assert.equal(s.env.DB.raw.prepare('SELECT COUNT(*) n FROM users').get().n, 3);
  const id = (await admin('admin/posts', 'POST', { ...POST, price: 0, title: "'); DROP TABLE posts;--" })).data.id;
  assert.equal(s.env.DB.raw.prepare('SELECT COUNT(*) n FROM posts').get().n, 1);
  await a('checkout', 'POST', { postId: id });
  assert.equal((await a('tickets')).data.tickets.length, 1);
  assert.equal((await b('tickets')).data.tickets.length, 0, 'b no ve los boletos de a');
  assert.equal((await b(`admin/posts/${id}/registrations`)).status, 403);
  assert.equal((await b('admin/checkin', 'POST', { postId: id, code: 'KOAW:x' })).status, 403);
  assert.equal((await call(s, "admin/posts/1'%20OR%20'1'='1/registrations")).status, 404, 'el id solo admite caracteres seguros');
});

// ---------------------------------------------------------------- En vivo (WebSockets)
const fakeLive = () => {
  const calls = [];
  return { calls, idFromName: (n) => n, get: () => ({ fetch: async (u, init) => {
    const url = typeof u === 'string' ? u : u.url;
    calls.push({ url, body: init?.body ? JSON.parse(init.body) : null });
    return new Response(init?.method === 'POST' ? 'ok' : 'upgraded', { status: 200 });
  } }) };
};
const WS = { Upgrade: 'websocket', Origin: ORIGIN };

test('L1 canal público: abierto, pero solo desde el mismo origen; canal inválido y sin Upgrade se rechazan', async () => {
  const s = setup({ LIVE: fakeLive() });
  assert.equal((await call(s, 'live?channel=public', 'GET', undefined, WS)).status, 200);
  assert.equal((await call(s, 'live?channel=public', 'GET', undefined, { Upgrade: 'websocket' })).status, 403, 'sin Origin');
  assert.equal((await call(s, 'live?channel=public', 'GET', undefined, { Upgrade: 'websocket', Origin: 'https://evil.example' })).status, 403, 'CSWSH');
  assert.equal((await call(s, 'live?channel=nada', 'GET', undefined, WS)).status, 400);
  assert.equal((await call(s, 'live?channel=public', 'GET', undefined, { Origin: ORIGIN })).status, 426);
  assert.equal((await call(setup(), 'live?channel=public', 'GET', undefined, WS)).status, 501, 'sin Durable Object');
});

test('L2 canal admin: anónimo 401, cliente 403, admin entra; sesión revocada no entra aunque el JWT siga vigente', async () => {
  const s = setup({ LIVE: fakeLive() }); const admin = await s.admin(); const cliente = await s.account('c@x.com');
  assert.equal((await call(s, 'live?channel=admin', 'GET', undefined, WS)).status, 401);
  assert.equal((await cliente('live?channel=admin', 'GET', undefined, WS)).status, 403);
  assert.equal((await admin('live?channel=admin', 'GET', undefined, WS)).status, 200);
  const jwtOnly = { ...WS, Cookie: `koaw_at=${cookieOf(admin, 'koaw_at')}` }; // JWT de admin vigente pero sin sesión
  assert.equal((await call(s, 'live?channel=admin', 'GET', undefined, jwtOnly)).status, 401);
  await admin('logout', 'POST', {});
  assert.ok(audits(s, 'ws_denied').length >= 1);
});

test('L3 publicar/editar/eliminar, entradas y registros avisan a los canales correctos', async () => {
  const live = fakeLive(); const s = setup({ LIVE: live }); const admin = await s.admin();
  const publishes = () => live.calls.filter((c) => c.body).map((c) => c.body);
  const id = (await admin('admin/posts', 'POST', { ...POST, price: 0 })).data.id;
  await admin(`admin/posts/${id}`, 'PUT', { ...POST, price: 0, title: 'Otro' });
  assert.deepEqual(publishes().slice(0, 2), [{ channels: ['public', 'admin'], event: { type: 'posts' } }, { channels: ['public', 'admin'], event: { type: 'posts' } }]);
  const c = await s.account('c@x.com');
  await c('checkout', 'POST', { postId: id });
  assert.deepEqual(publishes().at(-1), { channels: ['admin'], event: { type: 'registration', post_id: id } });
  const code = (await c('tickets')).data.tickets[0].code;
  await admin('admin/checkin', 'POST', { postId: id, code });
  const ev = publishes().at(-1);
  assert.deepEqual(ev.channels, ['admin']); assert.deepEqual([ev.event.type, ev.event.paid, ev.event.checked, ev.event.name], ['checkin', 1, 1, 'Persona']);
  assert.ok(!JSON.stringify(live.calls).includes('@x.com'), 'los eventos no llevan correos');
  const n = publishes().length;
  await admin('admin/checkin', 'POST', { postId: id, code }); // repetido: no es noticia
  assert.equal(publishes().length, n);
  assert.equal((await admin(`admin/posts/${id}`, 'DELETE')).status, 409, 'con boletos no se elimina');
  const id2 = (await admin('admin/posts', 'POST', POST)).data.id;
  await admin(`admin/posts/${id2}`, 'DELETE');
  assert.deepEqual(publishes().at(-1), { channels: ['public', 'admin'], event: { type: 'posts' } });
});

test('L4 si el canal en vivo falla, la acción principal sigue funcionando', async () => {
  const live = { idFromName: () => 'x', get: () => ({ fetch: async () => { throw new Error('DO caído'); } }) };
  const s = setup({ LIVE: live }); const admin = await s.admin(); const log = console.error; console.error = () => {};
  try { assert.equal((await admin('admin/posts', 'POST', POST)).status, 201); } finally { console.error = log; }
});

test('L5 LiveHub: publica solo al canal pedido, ignora mensajes ajenos y cierra los sockets de admin vencidos', async () => {
  globalThis.WebSocketRequestResponsePair = class { constructor(a, b) { this.a = a; this.b = b; } };
  const sock = (attach) => ({ sent: [], closed: null, send(m) { this.sent.push(m); }, close(c, r) { this.closed = [c, r]; }, deserializeAttachment: () => attach });
  const pub = [sock(), sock()]; const adm = [sock({ exp: Date.now() + 60000 }), sock({ exp: Date.now() - 1 })];
  let alarm = null;
  const ctx = { setWebSocketAutoResponse() {}, getWebSockets: (tag) => (tag === 'public' ? pub : adm), storage: { getAlarm: async () => null, setAlarm: async (t) => { alarm = t; } } };
  const hub = new LiveHub(ctx);
  await hub.fetch(new Request('https://hub/publish', { method: 'POST', body: JSON.stringify({ channels: ['admin'], event: { type: 'x' } }) }));
  assert.deepEqual(pub.map((p) => p.sent.length), [0, 0]); assert.deepEqual(adm.map((p) => p.sent.length), [1, 1]);
  hub.webSocketMessage(pub[0], '{"type":"hack"}'.repeat(5)); assert.equal(pub[0].closed[0], 1009);
  hub.webSocketMessage(pub[1], new ArrayBuffer(4)); assert.equal(pub[1].closed[0], 1009);
  await hub.alarm();
  assert.equal(adm[0].closed, null); assert.equal(adm[1].closed[0], 4001); assert.ok(alarm > Date.now());
  assert.equal((await hub.fetch(new Request('https://hub/connect?channel=public'))).status, 426);
  assert.equal((await hub.fetch(new Request('https://hub/connect?channel=xx', { headers: { Upgrade: 'websocket' } }))).status, 400);
});
