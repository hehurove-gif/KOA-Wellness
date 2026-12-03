import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, POST } from './helpers.mjs';
import { signWebhook } from '../src/stripe.js';

const SECRET = 'whsec_test';
const calls = [];
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), body: new URLSearchParams(init.body), headers: init.headers });
  const n = calls.length;
  return Response.json({ id: `cs_${n}`, url: `https://checkout.stripe.com/c/${n}` });
};

async function world(post = {}) {
  const s = setup({ STRIPE_SECRET_KEY: 'sk_test', STRIPE_WEBHOOK_SECRET: SECRET });
  const admin = await s.admin();
  const id = (await admin('admin/posts', 'POST', { ...POST, ...post })).data.id;
  const user = await s.account('c@x.com');
  const hook = async (type, object, secret = SECRET) => {
    const raw = JSON.stringify({ id: crypto.randomUUID(), type, data: { object } });
    return (await s.client()('stripe-webhook', 'POST', raw, { 'Stripe-Signature': await signWebhook(raw, secret) })).status;
  };
  const reg = () => s.env.DB.raw.prepare('SELECT * FROM registrations').get();
  const session = (extra = {}) => ({ id: reg().stripe_session_id, metadata: { reg_id: reg().id, amount: '50000' }, amount_total: 50000, currency: 'mxn', payment_status: 'paid', payment_intent: 'pi_1', ...extra });
  const buy = () => user('checkout', 'POST', { postId: id });
  const ticket = async () => (await user('tickets')).data.tickets[0];
  return { ...s, admin, user, id, hook, reg, session, buy, ticket };
}

test('P1 sin cuenta no se puede pagar', async () => {
  const w = await world();
  assert.equal((await w.client()('checkout', 'POST', { postId: w.id })).status, 401);
});

test('P2 el precio lo pone el servidor; reintentar reutiliza el enlace', async () => {
  const w = await world();
  calls.length = 0;
  const a = await w.user('checkout', 'POST', { postId: w.id, price: 1 });
  const b = await w.buy();
  assert.equal(a.data.url, b.data.url);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.get('line_items[0][price_data][unit_amount]'), '50000');
  assert.equal(calls[0].body.get('success_url'), 'https://koa-hub.com/wellness/cuenta.html?pago=ok');
  assert.equal(await w.ticket(), undefined);
});

test('P3 solo el webhook firmado confirma el boleto y libera el acceso', async () => {
  const w = await world();
  await w.buy();
  assert.equal(await w.hook('checkout.session.completed', w.session(), 'otro'), 400);
  assert.equal(w.reg().status, 'pending');
  await w.hook('checkout.session.completed', w.session());
  await w.hook('checkout.session.completed', w.session());
  const t = await w.ticket();
  assert.equal(t.status, 'paid');
  assert.equal(t.access_info, 'link-secreto');
  assert.equal(w.reg().notes, null);
  assert.equal((await w.buy()).status, 409);
  const list = (await w.admin(`admin/posts/${w.id}/registrations`)).data.attendees;
  assert.equal(list[0].email, 'c@x.com');
  assert.equal((await w.user(`admin/posts/${w.id}/registrations`)).status, 403);
});

test('P4 pago diferido (OXXO): en proceso sin acceso, luego confirmado', async () => {
  const w = await world();
  await w.buy();
  await w.hook('checkout.session.completed', w.session({ payment_status: 'unpaid' }));
  assert.equal((await w.ticket()).status, 'processing');
  assert.equal((await w.ticket()).access_info, '');
  assert.equal((await w.buy()).status, 409);
  await w.hook('checkout.session.async_payment_succeeded', w.session());
  assert.equal((await w.ticket()).status, 'paid');
});

test('P5 expirado permite reintentar; importe distinto queda en revisión; reembolso quita acceso', async () => {
  const w = await world();
  await w.buy();
  await w.hook('checkout.session.expired', w.session());
  assert.equal(w.reg().status, 'failed');
  assert.equal((await w.buy()).status, 200);
  assert.equal(w.reg().attempt, 2);
  await w.hook('checkout.session.completed', w.session({ amount_total: 100 }));
  assert.equal((await w.ticket()).status, 'review');
  assert.equal((await w.ticket()).access_info, '');
  await w.hook('charge.refunded', { refunded: true, payment_intent: 'pi_1' });
  assert.equal((await w.ticket()).status, 'refunded');
});

test('P6 cambio de precio cierra el enlace anterior', async () => {
  const w = await world();
  await w.buy();
  const old = w.reg().stripe_session_id;
  await w.admin(`admin/posts/${w.id}`, 'PUT', { ...POST, price: 60000 });
  calls.length = 0;
  assert.equal((await w.buy()).status, 200);
  assert.ok(calls[0].url.endsWith(`/checkout/sessions/${old}/expire`));
  assert.equal(calls[1].body.get('line_items[0][price_data][unit_amount]'), '60000');
});

test('P7 gratis se inscribe sin Stripe; pasado o borrador no se venden', async () => {
  const w = await world({ price: 0 });
  calls.length = 0;
  assert.equal((await w.buy()).data.registered, true);
  assert.equal(calls.length, 0);
  assert.equal((await w.ticket()).status, 'paid');
  const past = await world({ starts_at: '2020-01-01T10:00' });
  assert.equal((await past.buy()).status, 409);
  const draft = await world({ published: false });
  assert.equal((await draft.buy()).status, 404);
});

test('P8 no se borra una publicación con boletos; sin secretos de Stripe no se cobra', async () => {
  const w = await world();
  await w.buy();
  assert.equal((await w.admin(`admin/posts/${w.id}`, 'DELETE')).status, 409);
  await w.hook('checkout.session.expired', w.session());
  assert.equal((await w.admin(`admin/posts/${w.id}`, 'DELETE')).status, 200);
  const x = await world();
  delete x.env.STRIPE_WEBHOOK_SECRET;
  assert.equal((await x.buy()).status, 503);
});
