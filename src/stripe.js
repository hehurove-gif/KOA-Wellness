// Cliente mínimo de Stripe sobre fetch y verificación de webhooks (tomado de KOA-XHOCK).
import { hex, timingSafeEqual } from './http.js';

async function call(env, path, body, idempotencyKey) {
  const base = String(env.STRIPE_API_BASE || 'https://api.stripe.com').replace(/\/$/, '');
  const response = await fetch(`${base}/v1/${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }),
    },
    body,
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Stripe: ${data?.error?.message || response.status}`);
  return data;
}

export async function createSession(env, { reg, title, email, expiresAt, successUrl, cancelUrl }) {
  const body = new URLSearchParams({
    mode: 'payment',
    success_url: successUrl,
    cancel_url: cancelUrl,
    client_reference_id: reg.id,
    customer_email: email,
    expires_at: String(expiresAt),
    'metadata[reg_id]': reg.id,
    'metadata[amount]': String(reg.amount),
    'payment_intent_data[metadata][reg_id]': reg.id,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'mxn',
    'line_items[0][price_data][unit_amount]': String(reg.amount),
    'line_items[0][price_data][product_data][name]': `KOA Wellness — ${title}`,
  });
  const data = await call(env, 'checkout/sessions', body, `koaw-${reg.id}-${reg.attempt}`);
  if (!data.id || !data.url) throw new Error('Stripe: respuesta incompleta');
  return data;
}

export const expireSession = (env, id) => call(env, `checkout/sessions/${encodeURIComponent(id)}/expire`, new URLSearchParams());

async function hmacHex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

export async function verifyWebhook(rawBody, header, secret, { toleranceSeconds = 300, now = Date.now() } = {}) {
  if (!header || !secret) return false;
  const parts = header.split(',').map((p) => p.trim().split('='));
  const timestamp = parts.find(([k]) => k === 't')?.[1];
  const signatures = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!timestamp || !signatures.length || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > toleranceSeconds) return false;
  const expected = await hmacHex(secret, `${timestamp}.${rawBody}`);
  return signatures.some((s) => timingSafeEqual(s, expected));
}

export async function signWebhook(rawBody, secret, timestamp = Math.floor(Date.now() / 1000)) {
  return `t=${timestamp},v1=${await hmacHex(secret, `${timestamp}.${rawBody}`)}`;
}
