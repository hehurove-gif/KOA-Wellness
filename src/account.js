// Ajustes de cuenta: verificar correo, recuperar y cambiar contraseña, sesiones activas, perfil y baja de la cuenta.
import { json, HttpError, readJson, sha256Hex } from './http.js';
import { hashPassword, checkPassword, hasPassword, randomHex, limit, ip, clearCookies, accessCookie } from './auth.js';
import { checkPolicy } from './password.js';
import { mailEnabled, sendMail } from './mail.js';
import { audit } from './audit.js';

const TTL = { verify: 24 * 36e5, reset: 30 * 60e3 };
const siteUrl = (request, env, base) => `${env.SITE_URL ? String(env.SITE_URL).replace(/\/$/, '') : new URL(request.url).origin}${base}`;

// Un token por tipo y persona; en la base solo queda su hash y se consume una única vez.
async function issue(env, userId, kind) {
  const token = randomHex(32);
  await env.DB.prepare('DELETE FROM account_tokens WHERE user_id = ?1 AND kind = ?2').bind(userId, kind).run();
  await env.DB.prepare('INSERT INTO account_tokens (token_hash, user_id, kind, expires_at) VALUES (?1, ?2, ?3, ?4)').bind(await sha256Hex(token), userId, kind, Date.now() + TTL[kind]).run();
  return token;
}
async function consume(env, token, kind) {
  if (!/^[0-9a-f]{64}$/.test(String(token ?? ''))) return null;
  const row = await env.DB.prepare('DELETE FROM account_tokens WHERE token_hash = ?1 AND kind = ?2 AND expires_at > ?3 RETURNING user_id')
    .bind(await sha256Hex(token), kind, Date.now()).first();
  return row?.user_id ?? null;
}

export async function sendVerification({ request, env, base }, user) {
  const token = await issue(env, user.id, 'verify');
  return sendMail(env, { to: user.email, subject: 'Confirma tu correo — KOA Wellness',
    text: `Hola ${user.name}:\n\nConfirma tu correo para proteger tu cuenta:\n${siteUrl(request, env, base)}/cuenta.html?verificar=${token}\n\nEl enlace vence en 24 horas. Si no creaste esta cuenta, ignora este mensaje.` });
}

export async function verifyEmail({ request, env }) {
  const userId = await consume(env, (await readJson(request)).token, 'verify');
  if (!userId) throw new HttpError(400, 'El enlace no es válido o ya venció. Pide uno nuevo desde Mi cuenta.');
  await env.DB.prepare('UPDATE users SET email_verified = 1 WHERE id = ?1').bind(userId).run();
  await audit(env, request, 'email_verified', userId);
  return json(200, { ok: true });
}

export async function resendVerification(ctx) {
  const { request, env, user } = ctx;
  if (!mailEnabled(env)) throw new HttpError(503, 'El envío de correos aún no está activo.');
  if (user.verified) return json(200, { ok: true });
  await limit(env.DB, `verify-send:${user.id}`, 5, 3600);
  await sendVerification(ctx, user);
  return json(200, { ok: true });
}

// Siempre responde igual, exista o no el correo (no revela quién tiene cuenta).
export async function forgot(ctx) {
  const { request, env, base } = ctx;
  if (!mailEnabled(env)) throw new HttpError(503, 'La recuperación por correo aún no está activa. Escríbenos y te ayudamos.');
  const email = String((await readJson(request)).email ?? '').trim().toLowerCase().slice(0, 120);
  await limit(env.DB, `forgot-ip:${ip(request)}`, 10, 3600);
  await limit(env.DB, `forgot:${email}`, 3, 3600);
  const user = await env.DB.prepare('SELECT id, name, email FROM users WHERE email = ?1').bind(email).first();
  if (user) {
    const run = (async () => {
      const token = await issue(env, user.id, 'reset');
      await sendMail(env, { to: user.email, subject: 'Restablece tu contraseña — KOA Wellness',
        text: `Hola ${user.name}:\n\nPara elegir una contraseña nueva entra aquí (vence en 30 minutos):\n${siteUrl(request, env, base)}/cuenta.html?reset=${token}\n\nSi no lo pediste, ignora este mensaje: tu contraseña no cambia.` });
    })();
    ctx.ctx?.waitUntil ? ctx.ctx.waitUntil(run) : await run;
    await audit(env, request, 'password_reset_request', user.id);
  }
  return json(200, { ok: true });
}

export async function reset({ request, env }) {
  const body = await readJson(request);
  await limit(env.DB, `reset-ip:${ip(request)}`, 20, 3600);
  const userId = await consume(env, body.token, 'reset');
  if (!userId) throw new HttpError(400, 'El enlace no es válido o ya venció. Pide uno nuevo.');
  const user = await env.DB.prepare('SELECT email, name FROM users WHERE id = ?1').bind(userId).first();
  try { await checkPolicy(body.password, user, env); } catch (error) {
    // La contraseña no cumple: se devuelve el token para que pueda intentar de nuevo con el mismo enlace.
    await env.DB.prepare('INSERT OR REPLACE INTO account_tokens (token_hash, user_id, kind, expires_at) VALUES (?1, ?2, ?3, ?4)').bind(await sha256Hex(body.token), userId, 'reset', Date.now() + TTL.reset).run();
    throw error;
  }
  // Quien controla el correo puede entrar: se cambia la contraseña, se cierran TODAS las sesiones y el correo queda verificado.
  await env.DB.prepare('UPDATE users SET password_hash = ?2, email_verified = 1 WHERE id = ?1').bind(userId, await hashPassword(body.password)).run();
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(userId).run();
  await env.DB.prepare("DELETE FROM account_tokens WHERE user_id = ?1 AND kind = 'reset'").bind(userId).run();
  await audit(env, request, 'password_reset', userId);
  return json(200, { ok: true });
}

export async function changePassword({ request, env, user }) {
  const body = await readJson(request);
  await limit(env.DB, `pwchange:${user.id}`, 10);
  const row = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?1').bind(user.id).first();
  if (hasPassword(row.password_hash) && !(await checkPassword(String(body.current ?? '').slice(0, 200), row.password_hash))) {
    await audit(env, request, 'password_change_fail', user.id);
    throw new HttpError(403, 'La contraseña actual no es correcta.');
  }
  await checkPolicy(body.password, user, env);
  await env.DB.prepare('UPDATE users SET password_hash = ?2 WHERE id = ?1').bind(user.id, await hashPassword(body.password)).run();
  // Las demás sesiones se cierran; esta sigue.
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1 AND token_hash != ?2').bind(user.id, user.sid).run();
  await audit(env, request, 'password_change', user.id);
  return json(200, { ok: true });
}

export async function account({ env, user }) {
  const row = await env.DB.prepare('SELECT email_verified, password_hash, google_sub FROM users WHERE id = ?1').bind(user.id).first();
  const { results } = await env.DB.prepare('SELECT token_hash, created_at, ua FROM sessions WHERE user_id = ?1 AND expires_at > ?2 ORDER BY created_at DESC').bind(user.id, Date.now()).all();
  return json(200, {
    user: { email: user.email, name: user.name, role: user.role, verified: !!row.email_verified },
    hasPassword: hasPassword(row.password_hash), google: !!row.google_sub,
    sessions: results.map((s) => ({ id: s.token_hash.slice(0, 16), created_at: s.created_at, ua: s.ua, current: s.token_hash === user.sid })),
  });
}

export async function updateProfile({ request, env, base, user }) {
  const name = String((await readJson(request)).name ?? '').trim();
  if (name.length < 2 || name.length > 80) throw new HttpError(422, 'Escribe tu nombre.');
  await env.DB.prepare('UPDATE users SET name = ?2 WHERE id = ?1').bind(user.id, name).run();
  // El JWT lleva el nombre: se emite uno nuevo para que /me no muestre el anterior hasta 15 min.
  const c = await accessCookie(request, env, base, { ...user, name }, user.sid);
  return json(200, { ok: true, name }, c ? { 'Set-Cookie': [c] } : {});
}

export async function revokeSession({ request, env, user }) {
  const id = String((await readJson(request)).id ?? '');
  if (!/^[0-9a-f]{16}$/.test(id) || user.sid.startsWith(id)) throw new HttpError(422, 'Sesión inválida.');
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1 AND substr(token_hash, 1, 16) = ?2').bind(user.id, id).run();
  await audit(env, request, 'session_revoke', user.id);
  return json(200, { ok: true });
}

export async function logoutAll({ request, env, base, user }) {
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(user.id).run();
  await audit(env, request, 'logout_all', user.id);
  return json(200, { ok: true }, { 'Set-Cookie': clearCookies(request, base) });
}

// Baja de la cuenta: se borran los datos personales; los boletos pagados quedan anónimos para la contabilidad del evento.
export async function deleteAccount({ request, env, base, user }) {
  const body = await readJson(request);
  const row = await env.DB.prepare('SELECT password_hash FROM users WHERE id = ?1').bind(user.id).first();
  if (String(body.confirm ?? '').trim().toLowerCase() !== user.email) throw new HttpError(422, 'Escribe tu correo para confirmar.');
  if (hasPassword(row.password_hash) && !(await checkPassword(String(body.password ?? '').slice(0, 200), row.password_hash))) throw new HttpError(403, 'La contraseña no es correcta.');
  if (user.role === 'admin') {
    const others = await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND id != ?1").bind(user.id).first();
    if (!others.n) throw new HttpError(409, 'Eres la única persona administradora: nombra a otra antes de eliminar tu cuenta.');
  }
  await env.DB.prepare(`UPDATE users SET email = 'eliminada-' || id || '@invalid.koa', name = 'Cuenta eliminada', password_hash = '!', google_sub = NULL, email_verified = 0, role = 'client' WHERE id = ?1`).bind(user.id).run();
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(user.id).run();
  await env.DB.prepare('DELETE FROM account_tokens WHERE user_id = ?1').bind(user.id).run();
  await audit(env, request, 'account_delete', user.id);
  return json(200, { ok: true }, { 'Set-Cookie': clearCookies(request, base) });
}
