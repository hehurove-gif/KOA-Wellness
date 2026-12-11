// Compra de boletos (requiere cuenta), mis boletos, inscritos y webhook de Stripe.
import { json, HttpError, nowIso, readJson } from './http.js';
import { createSession, expireSession, verifyWebhook } from './stripe.js';
import { publish } from './live.js';
import { audit } from './audit.js';

// Hora actual de Ciudad de México (UTC-6 todo el año) con el mismo formato que posts.starts_at.
const mexicoNow = () => new Date(Date.now() - 6 * 36e5).toISOString().slice(0, 16);

export async function checkout({ request, env, base, user }) {
  const { postId } = await readJson(request);
  const db = env.DB;
  const post = await db.prepare('SELECT * FROM posts WHERE id = ?1 AND published = 1').bind(String(postId ?? '')).first();
  if (!post) throw new HttpError(404, 'Esta publicación ya no está disponible.');
  if (post.starts_at && post.starts_at < mexicoNow()) throw new HttpError(409, 'Este evento ya comenzó o terminó.');

  const old = await db.prepare('SELECT * FROM registrations WHERE user_id = ?1 AND post_id = ?2').bind(user.id, post.id).first();
  if (old?.status === 'paid' || old?.status === 'review') throw new HttpError(409, 'Ya tienes tu boleto.');
  if (old?.status === 'processing') throw new HttpError(409, 'Tu pago está en proceso de confirmación.');

  const free = post.price === 0;
  if (!free && (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET)) throw new HttpError(503, 'Los pagos aún no están disponibles.');

  const now = Math.floor(Date.now() / 1000);
  if (old?.status === 'pending' && old.checkout_url && old.expires_at > now + 60) {
    if (old.amount === post.price) return json(200, { url: old.checkout_url });
    // El precio cambió: se cierra el enlace anterior para que no se pueda cobrar dos veces.
    try { await expireSession(env, old.stripe_session_id); } catch { throw new HttpError(409, 'Tienes un pago abierto. Intenta más tarde.'); }
  }

  const expiresAt = now + 3600;
  const status = free ? 'paid' : 'pending';
  // La condición evita que un doble clic abra dos cobros a la vez.
  const reg = await db.prepare(`INSERT INTO registrations (id, user_id, post_id, status, amount, expires_at, created_at, updated_at)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)
    ON CONFLICT(user_id, post_id) DO UPDATE SET status = ?4, amount = ?5, expires_at = ?6, updated_at = ?7,
      attempt = attempt + 1, checked_in_at = NULL, checkout_url = NULL, stripe_session_id = NULL
    WHERE status NOT IN ('paid','processing','review') AND NOT (status = 'pending' AND checkout_url IS NULL AND updated_at > ?8)
    RETURNING id, amount, attempt`)
    .bind(crypto.randomUUID(), user.id, post.id, status, post.price, expiresAt, nowIso(), new Date(Date.now() - 30000).toISOString()).first();
  if (!reg) throw new HttpError(409, 'Tu pago se está preparando. Espera unos segundos.');
  if (free) { await publish(env, ['admin'], { type: 'registration', post_id: post.id }); return json(200, { registered: true }); }

  const page = `${new URL(request.url).origin}${base}/cuenta.html`;
  try {
    const session = await createSession(env, { reg, title: post.title, email: user.email, expiresAt, successUrl: `${page}?pago=ok`, cancelUrl: `${page}?evento=${post.id}` });
    await db.prepare('UPDATE registrations SET stripe_session_id = ?2, checkout_url = ?3 WHERE id = ?1').bind(reg.id, session.id, session.url).run();
    return json(200, { url: session.url });
  } catch (error) {
    console.error('checkout:', error?.message);
    await db.prepare("UPDATE registrations SET status = 'failed' WHERE id = ?1 AND status = 'pending'").bind(reg.id).run();
    throw new HttpError(502, 'No se pudo abrir el pago. Intenta en unos minutos.');
  }
}

export async function mine({ env, user }) {
  // El acceso privado solo sale de la base de datos si el boleto está pagado.
  const { results } = await env.DB.prepare(`SELECT CASE WHEN r.status = 'paid' THEN 'KOAW:' || r.id END AS code, r.checked_in_at, p.id AS post_id, p.type, p.title, p.starts_at, p.location, r.status, r.amount,
      CASE WHEN r.status = 'paid' THEN p.access_info ELSE '' END AS access_info
    FROM registrations r JOIN posts p ON p.id = r.post_id
    WHERE r.user_id = ?1 AND r.status IN ('paid','processing','review','refunded') ORDER BY r.created_at DESC`).bind(user.id).all();
  return json(200, { tickets: results });
}

export async function attendees({ env, params }) {
  const { results } = await env.DB.prepare(`SELECT 'KOAW:' || r.id AS code, u.name, u.email, r.status, r.amount, r.notes, r.checked_in_at FROM registrations r
    JOIN users u ON u.id = r.user_id WHERE r.post_id = ?1 AND r.status IN ('paid','processing','review','refunded') ORDER BY r.created_at`)
    .bind(params[0]).all();
  return json(200, { attendees: results });
}

// Control de acceso: solo admin. Un boleto entra una sola vez aunque dos puertas lo lean a la vez.
export async function checkin({ request, env, user }) {
  const { postId, code } = await readJson(request);
  const id = /^KOAW:([\w-]{1,64})$/.exec(String(code ?? ''))?.[1];
  const reg = id && await env.DB.prepare(`SELECT r.id, r.post_id, r.status, r.checked_in_at, u.name, p.title FROM registrations r
    JOIN users u ON u.id = r.user_id JOIN posts p ON p.id = r.post_id WHERE r.id = ?1`).bind(id).first();
  if (!reg) return json(200, { result: 'unknown' });
  const who = { name: reg.name, title: reg.title };
  if (reg.post_id !== postId) return json(200, { result: 'other_event', ...who });
  if (reg.status !== 'paid') return json(200, { result: 'unpaid', ...who });
  const r = await env.DB.prepare("UPDATE registrations SET checked_in_at = ?2 WHERE id = ?1 AND checked_in_at IS NULL AND status = 'paid'")
    .bind(reg.id, nowIso()).run();
  if (r.meta.changes) {
    const n = await env.DB.prepare(`SELECT COUNT(*) AS paid, COUNT(checked_in_at) AS checked FROM registrations WHERE post_id = ?1 AND status = 'paid'`).bind(reg.post_id).first();
    await audit(env, request, 'checkin', user.id, reg.id);
    await publish(env, ['admin'], { type: 'checkin', post_id: reg.post_id, name: reg.name, paid: n.paid, checked: n.checked });
    return json(200, { result: 'ok', ...who });
  }
  const row = await env.DB.prepare('SELECT checked_in_at FROM registrations WHERE id = ?1').bind(reg.id).first();
  return json(200, { result: 'repeated', checked_in_at: row.checked_in_at, ...who });
}

export async function webhook({ request, env }) {
  if (!env.STRIPE_WEBHOOK_SECRET) return json(503, { error: 'Webhook sin configurar.' });
  const raw = await request.text();
  if (raw.length > 262144) return json(413, { error: 'Demasiado grande.' });
  if (!(await verifyWebhook(raw, request.headers.get('Stripe-Signature'), env.STRIPE_WEBHOOK_SECRET))) { await audit(env, request, 'webhook_bad_signature'); return json(400, { error: 'Firma inválida.' }); }
  let event;
  try { event = JSON.parse(raw); } catch { return json(400, { error: 'Cuerpo inválido.' }); }
  const obj = event?.data?.object;
  if (!obj) return json(400, { error: 'Evento inválido.' });
  const db = env.DB;
  const now = nowIso();
  // Los eventos de otros proyectos de la misma cuenta de Stripe no traen reg_id y no cambian nada.
  const regId = obj.metadata?.reg_id ?? null;

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    if (!regId) return json(200, { received: true });
    const paid = obj.payment_status === 'paid';
    const ok = obj.amount_total === Number(obj.metadata.amount) && obj.currency === 'mxn';
    const status = !paid ? 'processing' : ok ? 'paid' : 'review';
    if (paid) {
      // Segundo cobro de un boleto ya pagado: se anota para reembolsarlo.
      await db.prepare(`UPDATE registrations SET notes = 'Cobro duplicado, revisar en Stripe: ' || ?2
        WHERE id = ?1 AND status = 'paid' AND stripe_session_id IS NOT ?2`).bind(regId, obj.id).run();
    }
    await db.prepare(`UPDATE registrations SET status = ?2, amount = ?3, stripe_session_id = ?4, stripe_payment_intent = ?5, updated_at = ?6
      WHERE id = ?1 AND status != 'paid' AND NOT (status = 'refunded' AND stripe_session_id IS ?4)`)
      .bind(regId, status, obj.amount_total, obj.id, obj.payment_intent ?? null, now).run();
    const reg = await db.prepare('SELECT post_id FROM registrations WHERE id = ?1').bind(regId).first();
    if (reg) await publish(env, ['admin'], { type: 'registration', post_id: reg.post_id });
  } else if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
    await db.prepare(`UPDATE registrations SET status = 'failed', updated_at = ?3
      WHERE id = ?1 AND stripe_session_id = ?2 AND status IN ('pending','processing')`).bind(regId, obj.id, now).run();
  } else if (event.type === 'charge.refunded' && obj.refunded === true && obj.payment_intent) {
    await db.prepare(`UPDATE registrations SET status = 'refunded', updated_at = ?2 WHERE stripe_payment_intent = ?1`)
      .bind(obj.payment_intent, now).run();
  }
  return json(200, { received: true });
}
