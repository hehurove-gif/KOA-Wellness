import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, POST } from './helpers.mjs';

async function world() {
  const s = setup();
  const admin = await s.admin();
  const make = async (title) => (await admin('admin/posts', 'POST', { ...POST, title, price: 0 })).data.id;
  const a = await make('A');
  const b = await make('B');
  const user = await s.account('c@x.com');
  await user('checkout', 'POST', { postId: a });
  const code = (await user('tickets')).data.tickets[0].code;
  const scan = async (postId, c = code) => (await admin('admin/checkin', 'POST', { postId, code: c })).data;
  return { ...s, admin, user, a, b, code, scan };
}

test('R1 solo el admin registra entradas', async () => {
  const w = await world();
  assert.equal((await w.client()('admin/checkin', 'POST', { postId: w.a, code: w.code })).status, 401);
  assert.equal((await w.user('admin/checkin', 'POST', { postId: w.a, code: w.code })).status, 403);
});

test('R2 entra una sola vez; otro evento y códigos falsos no pasan', async () => {
  const w = await world();
  assert.equal((await w.scan(w.b)).result, 'other_event');
  assert.equal((await w.scan(w.a, 'KOAW:falso')).result, 'unknown');
  assert.equal((await w.scan(w.a, 'https://otra.cosa')).result, 'unknown');
  const first = await w.scan(w.a);
  assert.deepEqual([first.result, first.name], ['ok', 'Persona']);
  assert.equal((await w.scan(w.a)).result, 'repeated');
  const [p] = (await w.admin(`admin/posts/${w.a}/registrations`)).data.attendees;
  assert.ok(p.checked_in_at);
});

test('R3 sin pago no hay código ni acceso', async () => {
  const w = await world();
  w.env.DB.raw.prepare("UPDATE registrations SET status='refunded'").run();
  assert.equal((await w.user('tickets')).data.tickets[0].code, null);
  assert.equal((await w.scan(w.a)).result, 'unpaid');
});
