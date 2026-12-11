// Pruebas de navegador Fase 4 — node tests/browser-fase4.mjs (docs/PLAN_PRUEBAS_FASE4_ADMIN_GOOGLE.md)
import { createRequire } from 'node:module';
import { serve } from './server.mjs';
import { CID, idToken, fakeGsi } from './google-mock.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

let fails = 0;
const t = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails++; };
const s = await serve({ GOOGLE_CLIENT_ID: CID, ADMIN_EMAILS: 'jefe@koa.mx' });
const off = await serve();
const b = await (await import('./preconsent.cjs')).default.launch(chromium);
const errors = [];
const newPage = async (w = 1280, h = 900) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  await ctx.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: fakeGsi }));
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept());
  return p;
};
const loginGoogle = async (p, claims) => { await p.evaluate((c) => { window.__CRED = c; }, await idToken(claims)); await p.click('#fakeG'); };

// --- Cuentas con Google
const p = await newPage();
await p.goto(`${s.url}cuenta.html`); await p.waitForSelector('#fakeG');
t('P1 con GOOGLE_CLIENT_ID aparece "Continuar con Google" en Mi cuenta', await p.isVisible('#googleBox'));
await loginGoogle(p, {}); await p.waitForSelector('#hello:visible');
t('P2 entrar con Google crea la cuenta y deja la sesión iniciada', (await p.textContent('#hello')).includes('Ana Pérez') && !(await p.isVisible('#adminLink')));
await p.reload(); await p.waitForSelector('#hello:visible');
t('P3 la sesión sobrevive a recargar', true);
const plain = await newPage(); await plain.goto(`${off.url}cuenta.html`); await plain.waitForSelector('#auth:visible');
t('P4 sin GOOGLE_CLIENT_ID no hay botón y el formulario de correo sigue ahí', !(await plain.isVisible('#googleBox')) && (await plain.$('#fakeG')) === null);
const blocked = await newPage(); await blocked.context().unroute('https://accounts.google.com/gsi/client');
await blocked.context().route('https://accounts.google.com/**', (r) => r.abort());
await blocked.goto(`${s.url}cuenta.html`); await blocked.waitForSelector('#auth:visible');
t('P5 si Google no carga (bloqueado/sin red) queda el formulario de correo', !(await blocked.isVisible('#googleBox')) && await blocked.isVisible('#auth'));

// --- Panel de conferencias
const a = await newPage();
await a.goto(`${s.url}admin.html`); await a.waitForSelector('#signin:visible');
t('P6 sin sesión el panel ofrece entrar con Google', await a.isVisible('#fakeG') && !(await a.isVisible('#form')));
await loginGoogle(a, { sub: 'g-cliente', email: 'cliente@gmail.com', name: 'Cliente' });
await a.waitForSelector('#msg.error:has-text("no tiene permiso")');
t('P7 una cuenta de Google que no es admin no entra al panel', !(await a.isVisible('#form')));
await a.goto(`${s.url}admin.html`); await a.waitForSelector('#signin:visible');
await a.click('#logout').catch(() => {});
const adm = await newPage(); await adm.goto(`${s.url}admin.html`); await adm.waitForSelector('#fakeG');
await loginGoogle(adm, { sub: 'g-jefe', email: 'jefe@koa.mx', name: 'Jefa KOA' });
await adm.waitForSelector('#form:visible');
t('P8 el correo de ADMIN_EMAILS entra con Google y ve el formulario', await adm.isVisible('#preview'));
t('P9 el tipo por defecto es Conferencia', (await adm.inputValue('[name=type]')) === 'platica');
await adm.fill('[name=title]', 'Salud 360: dormir mejor'); await adm.fill('[name=speaker]', 'Dra. Lucía Mora');
await adm.selectOption('[name=modality]', 'hibrida'); await adm.fill('[name=starts_at]', '2099-05-20T18:00');
await adm.fill('[name=location]', 'CDMX y Zoom'); await adm.fill('[name=price]', '0'); await adm.fill('[name=description]', 'Conferencia abierta');
const pv = await adm.textContent('#preview');
t('P10 la vista previa muestra tipo, ponente y modalidad en vivo', ['Conferencia', 'Salud 360: dormir mejor', 'Con Dra. Lucía Mora', 'Híbrida', 'Gratis'].every((k) => pv.includes(k)));
await adm.click('#form button:has-text("Guardar")'); await adm.waitForSelector('#list article');
t('P11 guardar sin marcar "Publicado" crea un borrador', (await adm.textContent('#list')).includes('Borrador') && (await adm.textContent('#msg')).includes('borrador'));
const pub = await newPage(); await pub.goto(s.url); await pub.waitForTimeout(800);
t('P12 el borrador no aparece en la agenda pública', !(await pub.textContent('#posts')).includes('dormir mejor'));
await adm.click('#list button:has-text("Publicar")'); await adm.waitForSelector('#list .chip.on');
await pub.reload(); await pub.waitForSelector('#posts .post');
const card = await pub.textContent('#posts');
t('P13 "Publicar" la muestra en la agenda con ponente y modalidad', card.includes('Con Dra. Lucía Mora') && card.includes('Híbrida') && card.includes('Conferencia'));
await adm.click('#list button:has-text("Duplicar")');
t('P14 Duplicar llena el formulario como borrador nuevo', (await adm.inputValue('[name=title]')).endsWith('(copia)') && !(await adm.isChecked('[name=published]')));
await adm.click('#form button:has-text("Guardar")'); await adm.waitForFunction(() => document.querySelectorAll('#list article').length === 2);
await adm.selectOption('#filter', 'draft');
t('P15 el filtro "Borradores" muestra solo la copia', (await adm.$$('#list article')).length === 1 && (await adm.textContent('#list')).includes('(copia)'));
await adm.selectOption('#filter', 'platica');
t('P16 el filtro "Conferencias" muestra las dos', (await adm.$$('#list article')).length === 2);
await adm.click('#list article:has-text("Salud 360: dormir mejor"):not(:has-text("(copia)")) button:has-text("Pasar a borrador")');
await adm.waitForSelector('#msg:has-text("borrador")');
await pub.reload(); await pub.waitForTimeout(800);
t('P17 "Pasar a borrador" la quita de la agenda', !(await pub.textContent('#posts')).includes('Con Dra. Lucía Mora'));
const m = await newPage(375, 760); await m.goto(`${s.url}admin.html`); await m.waitForSelector('#fakeG');
await loginGoogle(m, { sub: 'g-jefe', email: 'jefe@koa.mx' }); await m.waitForSelector('#form:visible');
t('P18 móvil: panel sin scroll horizontal y con la vista previa arriba', await m.evaluate(() => document.documentElement.scrollWidth <= 375)
  && await m.evaluate(() => document.querySelector('.preview').getBoundingClientRect().top < document.querySelector('#form').getBoundingClientRect().top));
await m.screenshot({ path: 'tests/admin-conferencias-m.png', fullPage: true });
await adm.screenshot({ path: 'tests/admin-conferencias.png', fullPage: true });
t('P19 sin errores JS', errors.length === 0);
if (errors.length) console.log(errors);
await b.close(); s.close(); off.close();
console.log(fails ? `${fails} fallaron` : 'Todas las pruebas pasaron');
process.exit(fails ? 1 : 0);
