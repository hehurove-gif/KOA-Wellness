// Política de contraseñas (NIST 800-63B / OWASP ASVS): largo mínimo, sin reglas de composición absurdas,
// lista de contraseñas comunes, que no contenga el correo y, si está activo, verificación de filtraciones (HIBP, k-anonimato).
import { HttpError, sha1Hex } from './http.js';

const COMMON = new Set(`password,password1,password12,password123,password1234,passw0rd,p@ssw0rd,123456,1234567,12345678,123456789,1234567890,12345678910,0123456789,
111111,11111111,1111111111,000000,00000000,123123,123123123,654321,qwerty,qwerty123,qwertyuiop,qwertyui1,asdfghjkl,asdfghjkl1,zxcvbnm,1q2w3e4r,1q2w3e4r5t,
abc123,abcd1234,abcdefgh,abcdefghij,iloveyou,iloveyou1,letmein,letmein123,welcome,welcome1,welcome123,admin,admin123,administrator,changeme,changeme123,
monkey,dragon,football,baseball,master,sunshine,princess,shadow,superman,batman,trustno1,whatever,starwars,
contrasena,contrasena1,contrasena123,contraseña,contraseña1,contraseña123,micontrasena,mipassword,clave123,clave1234,
koa,koawellness,koawellness1,koawellness123,wellness,wellness123,mexico,mexico123,mexico2024,mexico2025,mexico2026,bienestar,bienestar1,
123456a,a123456,a1234567,a123456789,1234qwer,qwer1234,q1w2e3r4,asd123456,pass1234,test1234,usuario123,usuario1234`.split(/[\s,]+/).filter(Boolean));

export const MIN = 10;
export const MAX = 128;

export async function checkPolicy(password, { email = '', name = '' } = {}, env = {}) {
  const p = String(password ?? '');
  if (p.length < MIN) throw new HttpError(422, `La contraseña debe tener al menos ${MIN} caracteres.`);
  if (p.length > MAX) throw new HttpError(422, `La contraseña no puede pasar de ${MAX} caracteres.`);
  const low = p.toLowerCase();
  const local = String(email).split('@')[0].toLowerCase();
  if (COMMON.has(low) || /^(.)\1+$/.test(p) || (local.length >= 4 && low.includes(local))
    || (name.length >= 4 && low.includes(name.toLowerCase().replace(/\s+/g, '')))) {
    throw new HttpError(422, 'Esa contraseña es muy fácil de adivinar. Usa una frase más larga o menos común.');
  }
  if (env.PWNED_CHECK === 'off') return;
  // Solo se envían 5 caracteres del hash SHA-1; si el servicio no responde, no se bloquea el registro.
  try {
    const h = (await sha1Hex(p)).toUpperCase();
    const res = await fetch(`https://api.pwnedpasswords.com/range/${h.slice(0, 5)}`, { headers: { 'Add-Padding': 'true' }, signal: AbortSignal.timeout(2000) });
    if (res.ok && (await res.text()).split('\n').some((l) => { const [suffix, n] = l.trim().split(':'); return suffix === h.slice(5) && Number(n) > 0; })) {
      throw new HttpError(422, 'Esa contraseña apareció en filtraciones de datos. Elige otra.');
    }
  } catch (error) { if (error instanceof HttpError) throw error; }
}
