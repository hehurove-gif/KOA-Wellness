// Acceso con Google (Google Identity Services). El navegador entrega un ID token (JWT RS256);
// aquí se verifica la firma con las llaves públicas de Google y se crea o vincula la cuenta.
// Se usa WebCrypto en lugar de una dependencia: son ~40 líneas y el Worker no necesita empaquetar nada.
import { TERMS_VERSION, accepted } from './legal.js';
import { json, HttpError, nowIso, readJson } from './http.js';
import { startSession, limit, ip } from './auth.js';
import { audit } from './audit.js';

const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const NO_PASSWORD = '!google'; // no tiene ":" → ninguna contraseña coincide

let certs = { keys: [], at: 0 };
async function googleKey(kid, force = false) {
  if (force || Date.now() - certs.at > 3600e3 || !certs.keys.some((k) => k.kid === kid)) {
    const res = await fetch(CERTS_URL, { cf: { cacheTtl: 3600 } });
    if (!res.ok) throw new HttpError(503, 'No pudimos contactar a Google. Intenta de nuevo.');
    certs = { keys: (await res.json()).keys ?? [], at: Date.now() };
  }
  return certs.keys.find((k) => k.kid === kid);
}

const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const parse = (s) => JSON.parse(new TextDecoder().decode(b64(s)));

export async function verifyIdToken(credential, clientId) {
  const bad = () => new HttpError(401, 'No pudimos verificar tu cuenta de Google.');
  const parts = typeof credential === 'string' ? credential.split('.') : [];
  if (parts.length !== 3 || credential.length > 4000) throw bad();
  let header, claims;
  try { header = parse(parts[0]); claims = parse(parts[1]); } catch { throw bad(); }
  if (header.alg !== 'RS256' || !header.kid) throw bad();
  let jwk = await googleKey(header.kid);
  if (!jwk) jwk = await googleKey(header.kid, true); // Google rota sus llaves
  if (!jwk) throw bad();
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  const now = Date.now() / 1000;
  if (!ok || claims.aud !== clientId || !ISSUERS.includes(claims.iss) || !(claims.exp > now - 60) || !claims.sub
    || claims.email_verified !== true || typeof claims.email !== 'string') throw bad();
  return claims;
}

const adminEmails = (env) => String(env.ADMIN_EMAILS ?? '').split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);

export const config = ({ env }) => json(200, { googleClientId: env.GOOGLE_CLIENT_ID || null, mail: !!(env.RESEND_API_KEY && env.MAIL_FROM), live: !!env.LIVE });

export async function google({ request, env, base }) {
  if (!env.GOOGLE_CLIENT_ID) throw new HttpError(503, 'El acceso con Google aún no está activado.');
  const body = await readJson(request);
  await limit(env.DB, `google:${ip(request)}`, 30);
  const claims = await verifyIdToken(body.credential, env.GOOGLE_CLIENT_ID);
  const email = claims.email.trim().toLowerCase();
  const name = String(claims.name || email.split('@')[0]).trim().slice(0, 80);
  const isAdmin = adminEmails(env).includes(email);

  let user = await env.DB.prepare('SELECT * FROM users WHERE google_sub = ?1').bind(claims.sub).first();
  if (!user) {
    user = await env.DB.prepare('SELECT * FROM users WHERE email = ?1').bind(email).first();
    if (user) {
      // Cuenta creada antes con correo y contraseña: Google ya verificó que el correo es de quien entra.
      // Se invalida la contraseña y las sesiones previas, por si alguien registró ese correo sin ser su dueño.
      await env.DB.prepare('UPDATE users SET google_sub = ?2, password_hash = ?3, email_verified = 1 WHERE id = ?1').bind(user.id, claims.sub, NO_PASSWORD).run();
      await audit(env, request, 'google_link', user.id);
      await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(user.id).run();
    } else {
      if (!accepted(body)) throw new HttpError(422, 'Para crear tu cuenta acepta los Términos y condiciones y el Aviso de privacidad.');
      user = { id: crypto.randomUUID(), email, name, role: 'client' };
      await env.DB.prepare(`INSERT INTO users (id, email, name, password_hash, role, created_at, google_sub, email_verified, terms_accepted_at, terms_version) VALUES (?1, ?2, ?3, ?4, 'client', ?5, ?6, 1, ?5, ?7)`)
        .bind(user.id, email, name, NO_PASSWORD, nowIso(), claims.sub, TERMS_VERSION).run();
    }
  }
  // El rol de administrador solo sale de ADMIN_EMAILS (correo verificado por Google), nunca del navegador.
  if (isAdmin && user.role !== 'admin') {
    await env.DB.prepare("UPDATE users SET role = 'admin' WHERE id = ?1").bind(user.id).run();
    user.role = 'admin';
    await audit(env, request, 'role_admin_granted', user.id, 'ADMIN_EMAILS');
  }
  await audit(env, request, 'google_login', user.id);
  return startSession(request, env, base, { ...user, verified: true }, 200);
}
