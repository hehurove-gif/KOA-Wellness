// Fase 6 — aceptación de Términos/Aviso (constancia en servidor) y coherencia de las páginas legales. Ver docs/PLAN_PRUEBAS_FASE6_LEGAL_COOKIES.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setup } from './helpers.mjs';
import { idToken, CID } from './google-mock.mjs';
import { TERMS_VERSION } from '../src/legal.js';

const file = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
const PAGES = ['privacidad.html', 'terminos.html', 'cookies.html'];
const reg = { name: 'Ana', email: 'a@x.com', password: 'una clave larga y rara 1' };

test('L1 registrarse exige aceptar Términos y Aviso: sin accept (o con false/"true") no se crea nada', async () => {
  const s = setup(); const c = s.client();
  for (const accept of [false, 'true', 1, null]) assert.equal((await c('register', 'POST', { ...reg, accept })).status, 422, String(accept));
  assert.equal(s.env.DB.raw.prepare('SELECT COUNT(*) n FROM users').get().n, 0);
  assert.equal(s.env.DB.raw.prepare('SELECT COUNT(*) n FROM sessions').get().n, 0);
});

test('L2 al aceptar se guarda la fecha y la versión del texto aceptado', async () => {
  const s = setup(); const c = s.client();
  assert.equal((await c('register', 'POST', { ...reg, accept: true })).status, 201);
  const u = s.env.DB.raw.prepare('SELECT terms_accepted_at a, terms_version v FROM users').get();
  assert.equal(u.v, TERMS_VERSION);
  assert.ok(Math.abs(Date.parse(u.a) - Date.now()) < 60000);
});

test('L3 Google: cuenta nueva exige aceptar; vincular una cuenta existente no vuelve a pedirlo', async () => {
  const s = setup({ GOOGLE_CLIENT_ID: CID }); const c = s.client();
  const cred = await idToken({ email: 'g@x.com', sub: 'g-9' });
  assert.equal((await c('google', 'POST', { credential: cred, accept: false })).status, 422);
  assert.equal(s.env.DB.raw.prepare('SELECT COUNT(*) n FROM users').get().n, 0);
  assert.equal((await c('google', 'POST', { credential: cred, accept: true })).status, 200);
  assert.equal(s.env.DB.raw.prepare('SELECT terms_version v FROM users').get().v, TERMS_VERSION);
  assert.equal((await s.client()('google', 'POST', { credential: cred, accept: false })).status, 200, 'ya existente: entra');
  await s.client()('register', 'POST', { ...reg, email: 'e@x.com', accept: true });
  assert.equal((await s.client()('google', 'POST', { credential: await idToken({ email: 'e@x.com', sub: 'g-10' }), accept: false })).status, 200, 'vincular');
});

test('L4 la versión del texto legal del navegador coincide con la del servidor', () => {
  assert.equal(/version:\s*'([^']+)'/.exec(file('legal.js'))[1], TERMS_VERSION);
  for (const p of PAGES) assert.ok(file(p).includes(`data-legal="version">${TERMS_VERSION}<`), p);
});

test('L5 las 3 páginas legales existen, tienen su estructura mínima y enlazan entre sí', () => {
  const must = {
    'privacidad.html': ['Responsable', 'Datos personales que recabamos', 'Finalidades', 'Encargados y transferencias', 'Conservación', 'ARCO', 'Medidas de seguridad', 'Menores', 'Cambios'],
    'terminos.html': ['Tu cuenta', 'Boletos y pagos', 'Cancelaciones y reembolsos', 'Bienestar y salud', 'Propiedad intelectual', 'Limitación de responsabilidad', 'Ley aplicable'],
    'cookies.html': ['koaw_session', 'koaw_at', 'koaw_consent', 'Analítica', 'Google', 'Stripe', 'Cómo controlar'],
  };
  for (const [p, words] of Object.entries(must)) { const h = file(p); for (const w of words) assert.ok(h.includes(w), `${p}: falta "${w}"`); for (const o of PAGES.filter((x) => x !== p)) assert.ok(h.includes(`href="${o}"`), `${p} → ${o}`); }
});

test('L6 compatibles con la CSP: sin scripts ni eventos en línea; todo dato del responsable sale de legal.js', () => {
  const keys = new Set(Object.keys({ ...JSON.parse('{"version":1,"fecha":1,"razonSocial":1,"domicilio":1,"correoPrivacidad":1,"jurisdiccion":1}') }));
  for (const p of [...PAGES, 'index.html', 'cuenta.html', 'admin.html']) {
    const h = file(p);
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(h), `${p}: script en línea`);
    assert.ok(!/\son(click|load|error)\s*=/i.test(h), `${p}: evento en línea`);
    for (const [, k] of h.matchAll(/data-legal="(\w+)"/g)) assert.ok(keys.has(k), `${p}: llave desconocida ${k}`);
  }
});

test('L7 el sitio enlaza lo legal: pie de la home, registro con casilla, Google con aviso; la analítica ya no se carga directo', () => {
  const home = file('index.html');
  for (const p of PAGES) assert.ok(home.includes(`href="${p}"`), p);
  assert.ok(home.includes('data-consent-open') && home.includes('src="consent.js"'));
  assert.ok(!/<script[^>]*src="\/js\/analytics\.js"/.test(home), 'analytics.js solo lo carga consent.js tras aceptar');
  const cuenta = file('cuenta.html');
  assert.match(cuenta, /name="accept"[^>]*required/); assert.ok(cuenta.includes('Al continuar con Google aceptas'));
});

test('L8 pendientes por completar antes de publicar (aviso, no falla)', () => {
  const l = file('legal.js');
  const empty = ['razonSocial', 'domicilio', 'correoPrivacidad', 'jurisdiccion'].filter((k) => new RegExp(`${k}:\\s*'',`).test(l));
  if (empty.length) console.warn(`⚠ Completa en public/legal.js antes de publicar: ${empty.join(', ')}`);
  assert.ok(true);
});
