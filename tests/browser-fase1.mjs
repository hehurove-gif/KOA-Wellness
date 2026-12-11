// Pruebas de navegador Fase 1 — node tests/browser-fase1.mjs
import { createRequire } from 'node:module';
import { serve } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

let fails = 0;
const t = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails++; };
const s = await serve();
const b = await (await import('./preconsent.cjs')).default.launch(chromium);
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept());

await p.goto(`${s.url}cuenta.html`);
await p.fill('[name=name]', 'Admin'); await p.fill('[name=email]', 'admin@koa.mx'); await p.fill('[name=password]', 'secreto123');
await p.check('[name=accept]'); await p.click('#authSubmit'); await p.waitForSelector('#hello:visible');
t('N1 crear cuenta deja la sesión iniciada', (await p.textContent('#hello')).includes('Admin'));
await p.goto(`${s.url}admin.html`); await p.waitForSelector('#msg.error');
t('N2 un cliente no ve el panel', !(await p.isVisible('#form')));
s.env.DB.raw.prepare("UPDATE users SET role='admin'").run();
await p.reload(); await p.waitForSelector('#form:visible');
await p.fill('[name=title]', '<img src=x onerror=alert(1)> Taller'); await p.fill('[name=price]', '350.50'); await p.check('[name=published]');
await p.fill('[name=starts_at]', '2099-04-01T10:00'); await p.click('#form button:has-text("Guardar")');
await p.waitForSelector('#list article');
t('N3 admin crea publicación', (await p.textContent('#list')).includes('$350.50'));
await p.click('#list button:has-text("Editar")'); await p.fill('[name=title]', 'Taller de respiración'); await p.click('#form button:has-text("Guardar")');
await p.waitForSelector('#list h3:has-text("respiración")');
t('N4 admin edita', (await p.$$('#list article')).length === 1);
await p.goto(s.url); await p.waitForSelector('#posts .post');
t('N5 aparece en la agenda pública', (await p.textContent('#posts')).includes('Taller de respiración'));
const m = await b.newPage({ viewport: { width: 375, height: 760 } });
await m.goto(s.url); await m.click('#posts .btn'); await m.waitForSelector('#guest:visible');
t('N6 visitante: primero cuenta, luego pago', (await m.textContent('#msg')).includes('Primero crea tu cuenta'));
t('N7 móvil sin scroll horizontal', await m.evaluate(() => document.documentElement.scrollWidth <= 375));
await p.goto(`${s.url}admin.html`); await p.click('#list button:has-text("Eliminar")'); await p.waitForSelector('text=Aún no hay');
t('N8 admin elimina', true);
t('N9 sin errores JS', errors.length === 0);
await b.close(); s.close();
console.log(fails ? `${fails} fallaron` : 'Todas las pruebas pasaron');
process.exit(fails ? 1 : 0);
