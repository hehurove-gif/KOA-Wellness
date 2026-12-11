// Cuentas con correo y contraseña (PBKDF2 de WebCrypto) y sesión en cookie HttpOnly guardada en D1.
import { json, HttpError, nowIso, hex, sha256Hex, timingSafeEqual, readJson } from './http.js';

const COOKIE = 'koaw_session';
const DAYS = 14;
const ITERATIONS = 100000; // máximo que permite Workers para PBKDF2

async function derive(password, saltHex) {
  const salt = Uint8Array.from(saltHex.match(/../g), (h) => parseInt(h, 16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, key, 256));
}
const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
export async function hashPassword(password) {
  const salt = randomHex(16);
  return `${salt}:${await derive(password, salt)}`;
}
async function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(await derive(password, salt), hash);
}

// Límite de intentos por clave (de KOA-XHOCK).
export async function limit(db, key, max, seconds = 600) {
  const start = Math.floor(Date.now() / 1000 / seconds) * seconds;
  const row = await db.prepare(`INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
    ON CONFLICT(key) DO UPDATE SET count = CASE WHEN window_start = excluded.window_start THEN count + 1 ELSE 1 END,
    window_start = excluded.window_start RETURNING count`).bind(key, start).first();
  if (Number(row?.count) > max) throw new HttpError(429, 'Demasiados intentos. Espera unos minutos.');
}

const token = (request) => (request.headers.get('Cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

function cookie(request, base, value, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=${base || '/'}; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export async function currentUser(request, env) {
  const t = token(request);
  if (!t) return null;
  return env.DB.prepare(`SELECT u.id, u.email, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?1 AND s.expires_at > ?2`).bind(await sha256Hex(t), Date.now()).first();
}

export async function startSession(request, env, base, user, status) {
  const t = randomHex(32);
  await env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?1').bind(Date.now()).run();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?1, ?2, ?3)')
    .bind(await sha256Hex(t), user.id, Date.now() + DAYS * 864e5).run();
  return json(status, { user: { email: user.email, name: user.name, role: user.role } },
    { 'Set-Cookie': cookie(request, base, t, DAYS * 86400) });
}

export const ip = (request) => request.headers.get('CF-Connecting-IP') || 'unknown';

export async function register({ request, env, base }) {
  const body = await readJson(request);
  const name = String(body.name ?? '').trim();
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (name.length < 2 || name.length > 80) throw new HttpError(422, 'Escribe tu nombre.');
  if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(422, 'Escribe un correo válido.');
  if (password.length < 8 || password.length > 200) throw new HttpError(422, 'La contraseña debe tener al menos 8 caracteres.');
  await limit(env.DB, `reg:${ip(request)}`, 10);
  const user = { id: crypto.randomUUID(), email, name, role: 'client' }; // el rol nunca viene del navegador
  const r = await env.DB.prepare(`INSERT OR IGNORE INTO users (id, email, name, password_hash, role, created_at) VALUES (?1, ?2, ?3, ?4, 'client', ?5)`)
    .bind(user.id, email, name, await hashPassword(password), nowIso()).run();
  if (!r.meta.changes) throw new HttpError(409, 'Ya existe una cuenta con ese correo.');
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
  const stored = user?.password_hash?.includes(':') ? user.password_hash : `${'00'.repeat(16)}:x`; // cuentas de Google no tienen contraseña
  const ok = await checkPassword(password, stored);
  if (!user || !ok) throw new HttpError(401, 'Correo o contraseña incorrectos.');
  return startSession(request, env, base, user, 200);
}

export async function logout({ request, env, base }) {
  const t = token(request);
  if (t) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(await sha256Hex(t)).run();
  return json(200, { ok: true }, { 'Set-Cookie': cookie(request, base, '', 0) });
}
