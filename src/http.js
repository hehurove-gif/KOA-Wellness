// Utilidades HTTP (adaptadas de KOA-XHOCK).
// Un valor de cabecera puede ser una lista (varios Set-Cookie).
export function json(status, body, headers = {}) {
  const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  for (const [k, v] of Object.entries(headers)) for (const item of [].concat(v)) h.append(k, item);
  return new Response(JSON.stringify(body), { status, headers: h });
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const nowIso = () => new Date().toISOString();
export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha1Hex = async (text) => hex(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text)));
export const sha256Hex = async (text) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

export function timingSafeEqual(a, b) {
  const x = new TextEncoder().encode(String(a));
  const y = new TextEncoder().encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export async function readJson(request) {
  if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) throw new HttpError(415, 'Formato no soportado.');
  if (Number(request.headers.get('Content-Length')) > 20000) throw new HttpError(413, 'La información es demasiado grande.');
  const text = await request.text();
  if (text.length > 20000) throw new HttpError(413, 'La información es demasiado grande.');
  try {
    const data = JSON.parse(text);
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch { /* cae al error */ }
  throw new HttpError(400, 'Datos inválidos.');
}
