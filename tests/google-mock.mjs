// Simula a Google en las pruebas: llaves RSA propias, ID tokens firmados y los certificados públicos en fetch.
export const CID = 'cliente-123.apps.googleusercontent.com';
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, ...rest) => (String(url).startsWith('https://www.googleapis.com/oauth2/v3/certs')
  ? new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'Content-Type': 'application/json' } })
  : realFetch(url, ...rest));
export async function idToken(claims = {}) {
  const h = b64u(JSON.stringify({ alg: 'RS256', kid: 'k1', typ: 'JWT' }));
  const p = b64u(JSON.stringify({ iss: 'https://accounts.google.com', aud: CID, sub: 'g-1', email: 'ana@gmail.com', email_verified: true, name: 'Ana Pérez', exp: Math.floor(Date.now() / 1000) + 3600, ...claims }));
  return `${h}.${p}.${b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(`${h}.${p}`)))}`;
}
// Sustituye el script de Google en el navegador por un botón falso que entrega window.__CRED.
export const fakeGsi = `window.google={accounts:{id:{initialize(o){window.__cb=o.callback},renderButton(el){el.innerHTML='<button type="button" id="fakeG">Continuar con Google</button>';el.querySelector('#fakeG').onclick=()=>window.__cb({credential:window.__CRED})}}}}`;
