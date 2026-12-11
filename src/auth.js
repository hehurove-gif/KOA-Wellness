// Cuentas y sesiones.
// - Contraseñas: PBKDF2-SHA256 (WebCrypto).
// - Sesión larga y REVOCABLE: token aleatorio opaco en cookie HttpOnly; en D1 solo se guarda su hash.
// - Acceso de vida corta: JWT HS256 de 15 min en otra cookie HttpOnly. Las rutas de solo lectura lo aceptan sin tocar la base;
//   las que cambian datos, el panel de admin y la sensibles consultan la sesión en D1 (revocación inmediata).
import { TERMS_VERSION, accepted } from './legal.js';
import { json, HttpError, nowIso, hex, sha256Hex, timingSafeEqual, readJson } from './http.js';
import { signJwt, verifyJwt, secretsOf } from './jwt.js';
import { checkPolicy } from './password.js';
import { audit } from './audit.js';
import { mailEnabled } from './mail.js';
import { sendVerification } from './account.js';

const COOKIE = 'koaw_session';
const ACCESS = 'koaw_at';
const DAYS = 14;
const ACCESS_SECONDS = 15 * 60;
const ITERATIONS = 100000; // máximo que permite Workers para PBKDF2

async function derive(password, saltHex) {
  const salt = Uint8Array.from(saltHex.match(/../g), (h) => parseInt(h, 16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, key, 256));
}
export const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
export async function hashPassword(password) {
  const salt = randomHex(16);
  return `${salt}:${await derive(password, salt)}`;
}
// Las cuentas solo-Google guardan "!google" (sin ":"): ninguna contraseña coincide.
export const hasPassword = (stored) => typeof stored === 'string' && stored.includes(':');
export async function checkPassword(password, stored) {
  const [salt, hash] = hasPassword(stored) ? stored.split(':') : [`${'00'.repeat(16)}`, 'x'];
  const ok = timingSafeEqual(await derive(password, salt), hash);
  return ok && hasPassword(stored);
}

// Límite de intentos por clave (de KOA-XHOCK).
export async function limit(db, key, max, seconds = 600) {
  const start = Math.floor(Date.now() / 1000 / seconds) * seconds;
  const row = await db.prepare(`INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
    ON CONFLICT(key) DO UPDATE SET count = CASE WHEN window_start = excluded.window_start THEN count + 1 ELSE 1 END,
    window_start = excluded.window_start RETURNING count`).bind(key, start).first();
  if (Number(row?.count) > max) throw new HttpError(429, 'Demasiados intentos. Espera unos minutos.');
}

const readCookie = (request, name) => (request.headers.get('Cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

function setCookie(request, base, name, value, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${name}=${value}; Path=${base || '/'}; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
export const clearCookies = (request, base) => [setCookie(request, base, COOKIE, '', 0), setCookie(request, base, ACCESS, '', 0)];

const publicUser = (u) => ({ email: u.email, name: u.name, role: u.role, verified: !!u.verified });

export async function accessCookie(request, env, base, user, sid) {
  const [secret] = secretsOf(env);
  if (!secret) return null;
  const jwt = await signJwt({ sub: user.id, email: user.email, name: user.name, role: user.role, ver: user.verified ? 1 : 0, sid }, secret, ACCESS_SECONDS);
  return setCookie(request, base, ACCESS, jwt, ACCESS_SECONDS);
}

// strict = true consulta la sesión en D1 (rol y revocación al instante); false acepta un JWT vigente.
export async function currentUser(request, env, base = '', { strict = false } = {}) {
  const rt = readCookie(request, COOKIE);
  const at = readCookie(request, ACCESS);
  const secrets = secretsOf(env);
  const claims = at && secrets.length ? await verifyJwt(at, secrets) : null;
  if (claims && !strict) return { id: claims.sub, email: claims.email, name: claims.name, role: claims.role, verified: claims.ver === 1, sid: claims.sid };
  if (!rt) return null;
  const sid = await sha256Hex(rt);
  const row = await env.DB.prepare(`SELECT u.id, u.email, u.name, u.role, u.email_verified FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?1 AND s.expires_at > ?2`).bind(sid, Date.now()).first();
  if (!row) return null;
  const user = { id: row.id, email: row.email, name: row.name, role: row.role, verified: !!row.email_verified, sid };
  // JWT ausente, vencido o con datos distintos a los de la base (rol, nombre, correo verificado): se renueva.
  if (!claims || claims.sid !== sid || claims.role !== user.role || claims.name !== user.name || claims.ver !== (user.verified ? 1 : 0)) {
    const c = await accessCookie(request, env, base, user, sid);
    if (c) user.setCookies = [c];
  }
  return user;
}

export const ip = (request) => request.headers.get('CF-Connecting-IP') || 'unknown';

export async function startSession(request, env, base, user, status) {
  if (!secretsOf(env).length) throw new HttpError(503, 'La seguridad del sitio aún no está configurada (SESSION_SECRET).');
  const t = randomHex(32);
  const sid = await sha256Hex(t);
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?1').bind(Date.now()).run();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at, ua) VALUES (?1, ?2, ?3, ?4, ?5)')
    .bind(sid, user.id, Date.now() + DAYS * 864e5, Date.now(), (request.headers.get('User-Agent') || '').slice(0, 160)).run();
  const full = { ...user, verified: user.verified ?? !!user.email_verified };
  return json(status, { user: publicUser(full) }, { 'Set-Cookie': [setCookie(request, base, COOKIE, t, DAYS * 86400), await accessCookie(request, env, base, full, sid)] });
}

export async function register({ request, env, base, ctx }) {
  const body = await readJson(request);
  const name = String(body.name ?? '').trim();
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (name.length < 2 || name.length > 80) throw new HttpError(422, 'Escribe tu nombre.');
  if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(422, 'Escribe un correo válido.');
  if (!accepted(body)) throw new HttpError(422, 'Para crear tu cuenta acepta los Términos y condiciones y el Aviso de privacidad.');
  await limit(env.DB, `reg:${ip(request)}`, 10);
  await checkPolicy(password, { email, name }, env);
  const user = { id: crypto.randomUUID(), email, name, role: 'client', verified: false }; // el rol nunca viene del navegador
  const r = await env.DB.prepare(`INSERT OR IGNORE INTO users (id, email, name, password_hash, role, created_at, terms_accepted_at, terms_version) VALUES (?1, ?2, ?3, ?4, 'client', ?5, ?5, ?6)`)
    .bind(user.id, email, name, await hashPassword(password), nowIso(), TERMS_VERSION).run();
  if (!r.meta.changes) throw new HttpError(409, 'Ya existe una cuenta con ese correo.');
  await audit(env, request, 'register', user.id);
  if (mailEnabled(env)) { const p = sendVerification({ request, env, base }, user); ctx?.waitUntil ? ctx.waitUntil(p) : await p; }
  return startSession(request, env, base, user, 201);
}

export async function login({ request, env, base }) {
  const body = await readJson(request);
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '').slice(0, 200);
  await limit(env.DB, `login-ip:${ip(request)}`, 30);
  await limit(env.DB, `login:${email}`, 10);
  const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?1').bind(email).first();
  // Se deriva siempre, exista o no el correo, para no revelarlo por el tiempo de respuesta.
  const ok = await checkPassword(password, user?.password_hash);
  if (!user || !ok) { await audit(env, request, 'login_fail', user?.id ?? null, email.slice(0, 60)); throw new HttpError(401, 'Correo o contraseña incorrectos.'); }
  await audit(env, request, 'login_ok', user.id);
  return startSession(request, env, base, { ...user, verified: !!user.email_verified }, 200);
}

export async function logout({ request, env, base }) {
  const t = readCookie(request, COOKIE);
  if (t) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(await sha256Hex(t)).run();
  return json(200, { ok: true }, { 'Set-Cookie': clearCookies(request, base) });
}
