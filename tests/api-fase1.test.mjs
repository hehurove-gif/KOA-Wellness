import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.js';
import { setup, POST } from './helpers.mjs';

test('A1 registro crea cliente con cookie segura; no guarda la contraseña en claro', async () => {
  const { env, client } = setup();
  const r = await client()('register', 'POST', { name: 'Ana', email: 'ANA@x.com', password: 'secreto123', role: 'admin' });
  assert.equal(r.status, 201);
  assert.equal(r.data.user.role, 'client');
  assert.match(r.set, /HttpOnly; SameSite=Lax; Max-Age=\d+; Secure/);
  assert.match(r.set, /Path=\/wellness/);
  const u = env.DB.raw.prepare('SELECT * FROM users').get();
  assert.equal(u.email, 'ana@x.com');
  assert.ok(!u.password_hash.includes('secreto123'));
});

test('A2 validaciones y correo duplicado', async () => {
  const { client, account } = setup();
  await account('a@x.com');
  const c = client();
  assert.equal((await c('register', 'POST', { name: 'Ana', email: 'a@x.com', password: 'secreto123' })).status, 409);
  assert.equal((await c('register', 'POST', { name: 'Ana', email: 'malo', password: 'secreto123' })).status, 422);
  assert.equal((await c('register', 'POST', { name: 'Ana', email: 'b@x.com', password: '123' })).status, 422);
  assert.equal((await c('register', 'POST', 'no-json')).status, 400);
});

test('A3 login, logout y freno a fuerza bruta', async () => {
  const { client, account } = setup();
  await account('a@x.com');
  const c = client();
  assert.equal((await c('login', 'POST', { email: 'a@x.com', password: 'mala-clave' })).status, 401);
  assert.equal((await c('login', 'POST', { email: 'a@x.com', password: 'secreto123' })).status, 200);
  assert.equal((await c('me')).data.user.email, 'a@x.com');
  await c('logout', 'POST', {});
  assert.equal((await c('me')).data.user, null);
  let last;
  for (let i = 0; i < 12; i++) last = await c('login', 'POST', { email: 'a@x.com', password: 'mala-clave' });
  assert.equal(last.status, 429);
});

test('A4 el CRUD exige admin (anónimo 401, cliente 403)', async () => {
  const { client, account } = setup();
  const cli = await account('c@x.com');
  for (const [path, method] of [['admin/posts', 'GET'], ['admin/posts', 'POST'], ['admin/posts/x', 'PUT'], ['admin/posts/x', 'DELETE']]) {
    assert.equal((await client()(path, method)).status, 401);
    assert.equal((await cli(path, method)).status, 403);
  }
});

test('A5 CRUD completo; el público solo ve publicados y nunca el acceso privado', async () => {
  const { client, admin } = setup();
  const a = await admin();
  const { data, status } = await a('admin/posts', 'POST', { ...POST, published: false });
  assert.equal(status, 201);
  assert.equal((await client()('posts')).data.posts.length, 0);
  assert.equal((await a(`admin/posts/${data.id}`, 'PUT', { ...POST, title: 'Nuevo' })).status, 200);
  const [p] = (await client()('posts')).data.posts;
  assert.equal(p.title, 'Nuevo');
  assert.ok(!('access_info' in p));
  assert.equal((await a('admin/posts')).data.posts[0].access_info, 'link-secreto');
  assert.equal((await a(`admin/posts/${data.id}`, 'DELETE')).status, 200);
  assert.equal((await a(`admin/posts/${data.id}`, 'DELETE')).status, 404);
});

test('A6 validación de publicaciones', async () => {
  const { admin } = setup();
  const a = await admin();
  for (const bad of [{ type: 'otro' }, { title: '' }, { price: 500 }, { price: -1 }, { price: 10.5 }, { starts_at: 'mañana' }, { image_url: 'javascript:alert(1)' }]) {
    assert.equal((await a('admin/posts', 'POST', { ...POST, ...bad })).status, 422, JSON.stringify(bad));
  }
});

test('A7 rechaza otro origen; sin base de datos responde 503 y el sitio sigue', async () => {
  const { client } = setup();
  assert.equal((await client()('register', 'POST', {}, { Origin: 'https://malo.com' })).status, 403);
  const env = { ASSETS: { fetch: async () => new Response('asset') } };
  assert.equal((await worker.fetch(new Request('https://koa-hub.com/wellness/api/posts'), env)).status, 503);
  assert.equal(await (await worker.fetch(new Request('https://koa-hub.com/wellness/'), env)).text(), 'asset');
});
