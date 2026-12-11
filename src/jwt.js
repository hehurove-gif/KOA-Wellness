// JWT HS256 con WebCrypto. Se usa como token de ACCESO de vida corta (15 min) en una cookie HttpOnly;
// la sesión larga y revocable vive en D1 (ver auth.js). Reglas: el algoritmo está fijado (no se lee del token,
// así no hay "alg: none" ni confusión RS256/HS256), se verifica emisor, audiencia y expiración, y la firma se compara en tiempo constante.
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const HEADER = b64u(enc.encode('{"alg":"HS256","typ":"JWT"}'));
export const ISS = 'koa-wellness';
export const AUD = 'koaw';

const hmacKey = (secret, usage) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);

// SESSION_SECRET (y, al rotarlo, SESSION_SECRET_PREVIOUS) deben tener al menos 32 caracteres.
export const secretsOf = (env) => [env.SESSION_SECRET, env.SESSION_SECRET_PREVIOUS].filter((s) => typeof s === 'string' && s.length >= 32);

export async function signJwt(claims, secret, ttlSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const payload = b64u(enc.encode(JSON.stringify({ ...claims, iss: ISS, aud: AUD, iat: now, exp: now + ttlSeconds, jti: crypto.randomUUID() })));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret, 'sign'), enc.encode(`${HEADER}.${payload}`));
  return `${HEADER}.${payload}.${b64u(sig)}`;
}

export async function verifyJwt(token, secrets) {
  const parts = typeof token === 'string' && token.length < 2000 ? token.split('.') : [];
  if (parts.length !== 3 || parts[0] !== HEADER) return null; // cabecera idéntica a la esperada
  let sig;
  try { sig = unb64u(parts[2]); } catch { return null; }
  let valid = false;
  for (const secret of secrets) {
    if (await crypto.subtle.verify('HMAC', await hmacKey(secret, 'verify'), sig, enc.encode(`${parts[0]}.${parts[1]}`))) { valid = true; break; }
  }
  if (!valid) return null;
  let claims;
  try { claims = JSON.parse(new TextDecoder().decode(unb64u(parts[1]))); } catch { return null; }
  const now = Date.now() / 1000;
  if (claims.iss !== ISS || claims.aud !== AUD || !(claims.exp > now) || !(claims.iat <= now + 60) || !claims.sub) return null;
  return claims;
}
