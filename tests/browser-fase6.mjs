// Pruebas de navegador Fase 6 — páginas legales y cookies configurables (SIN consentimiento previo). node tests/browser-fase6.mjs
import { createRequire } from 'node:module';
import { serve } from './server.mjs';
import { CID, fakeGsi } from './google-mock.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

let fails = 0;
const t = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails++; };
const s = await serve({ GOOGLE_CLIENT_ID: CID });
const b = await chromium.launch();
const errors = [];
// Cada "visitante" es un contexto nuevo (sin localStorage) que registra qué pidió a la red.
async function visitor(opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, ...opts });
  const seen = [];
  await ctx.route('https://accounts.google.com/gsi/client', (r) => { seen.push('google'); r.fulfill({ contentType: 'text/javascript', body: fakeGsi }); });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const p = await ctx.newPage();
  p.on('request', (r) => { if (r.url().includes('/js/analytics.js')) seen.push('analytics'); });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (/Content Security Policy/.test(m.text())) errors.push(m.text()); });
  p.seen = seen; p.ctx = ctx;
  return p;
}
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('koaw_consent') || 'null'));

// --- primera visita
let p = await visitor();
await p.goto(s.url); await p.waitForSelector('.ck');
t('K1 primera visita: banner con 3 opciones de igual peso', (await p.locator('.ck button').allTextContents()).join('|') === 'Solo necesarias|Configurar|Aceptar todas');
await p.waitForTimeout(600);
t('K2 sin elección no se carga analítica', !p.seen.includes('analytics'));
t('K3 el banner enlaza la política de cookies', await p.locator('.ck a[href="cookies.html"]').count() === 1);

// --- solo necesarias
await p.click('.ck button:has-text("Solo necesarias")');
await p.waitForSelector('.ck', { state: 'detached' });
t('K4 "Solo necesarias" guarda la elección', JSON.stringify(await stored(p)).includes('"analitica":false') && JSON.stringify(await stored(p)).includes('"terceros":false'));
await p.reload(); await p.waitForTimeout(600);
t('K5 no vuelve a preguntar ni carga analítica', !(await p.locator('.ck').count()) && !p.seen.includes('analytics'));

// --- el pie permite cambiar; configurar por categoría
await p.click('[data-consent-open]'); await p.waitForSelector('dialog[open]');
t('K6 "Necesarias" activa y bloqueada; las demás apagadas', (await p.isDisabled('#ck-necesarias')) && (await p.isChecked('#ck-necesarias')) && !(await p.isChecked('#ck-analitica')) && !(await p.isChecked('#ck-terceros')));
await p.keyboard.press('Escape');
t('K7 Escape cierra sin cambiar nada', !(await p.locator('dialog[open]').count()) && (await stored(p)).analitica === false);
await p.click('[data-consent-open]'); await p.check('#ck-analitica'); await p.click('dialog button:has-text("Guardar mi elección")');
let st = await stored(p);
t('K8 activar solo analítica se guarda por categoría', st.analitica === true && st.terceros === false);
await p.waitForTimeout(500);
t('K9 al aceptar analítica se carga el script en la misma visita', p.seen.includes('analytics'));

// --- revocar recarga sin analítica
const q = await visitor();
await q.goto(s.url); await q.click('.ck button:has-text("Aceptar todas")'); await q.waitForTimeout(500);
t('K10 "Aceptar todas" guarda todo y carga analítica', (await stored(q)).analitica === true && (await stored(q)).terceros === true && q.seen.includes('analytics'));
q.seen.length = 0;
await Promise.all([q.waitForNavigation(), (async () => { await q.click('[data-consent-open]'); await q.uncheck('#ck-analitica'); await q.click('dialog button:has-text("Guardar mi elección")'); })()]);
await q.waitForTimeout(600);
t('K11 revocar analítica recarga la página sin cargarla', !q.seen.includes('analytics') && (await stored(q)).analitica === false);

// --- caducidad y versión
const e = await visitor();
await e.addInitScript(() => localStorage.setItem('koaw_consent', JSON.stringify({ v: 1, ts: Date.now() - 400 * 864e5, analitica: true, terceros: true })));
await e.goto(s.url); await e.waitForSelector('.ck'); await e.waitForTimeout(400);
t('K12 una elección de más de 12 meses vuelve a preguntarse y no carga analítica', !e.seen.includes('analytics'));
const v = await visitor();
await v.addInitScript(() => localStorage.setItem('koaw_consent', JSON.stringify({ v: 0, ts: Date.now(), analitica: true, terceros: true })));
await v.goto(s.url); await v.waitForSelector('.ck');
t('K13 una versión anterior de las categorías vuelve a preguntarse', true);

// --- Google no se carga sin consentimiento
const g = await visitor();
await g.goto(`${s.url}cuenta.html`); await g.waitForSelector('#googleBox:visible'); await g.waitForTimeout(500);
t('K14 sin consentimiento no se pide nada a Google; se ofrece el botón con aviso', !g.seen.includes('google') && (await g.locator('#googleBtn button').textContent()).includes('Continuar con Google'));
await g.click('.ck button:has-text("Solo necesarias")');
await g.click('#googleBtn button:has-text("Continuar con Google")');
await g.waitForSelector('#fakeG', { timeout: 5000 });
t('K15 al usar el botón se pide consentimiento de terceros y recién entonces carga Google', g.seen.includes('google') && (await stored(g)).terceros === true);
const g2 = await visitor();
await g2.goto(`${s.url}cuenta.html`); await g2.click('.ck button:has-text("Aceptar todas")'); await g2.waitForSelector('#fakeG', { timeout: 5000 });
t('K16 aceptar desde el banner dibuja el botón de Google sin recargar', true);

// --- registro: casilla de Términos
const r = await visitor();
await r.goto(`${s.url}cuenta.html`); await r.click('.ck button:has-text("Solo necesarias")');
await r.fill('[name=name]', 'Ana'); await r.fill('[name=email]', 'k@x.com'); await r.fill('[name=password]', 'una clave larga y rara 1');
await r.click('#authSubmit');
t('K17 sin marcar la casilla no se puede crear la cuenta', !(await r.isVisible('#hello')) && (await r.locator('#acceptField a').count()) === 2);
await r.check('[name=accept]'); await r.click('#authSubmit'); await r.waitForSelector('#hello:visible');
const row = s.env.DB.raw.prepare("SELECT terms_accepted_at a, terms_version v FROM users WHERE email='k@x.com'").get();
t('K18 la aceptación queda registrada con fecha y versión', !!row.a && row.v === '2026-12-11');
await r.click('#logout'); await r.waitForSelector('#guest:visible'); await r.click('#switch');
t('K19 en "iniciar sesión" la casilla no aparece', !(await r.isVisible('#acceptField')));

// --- páginas legales
const l = await visitor(); await l.goto(`${s.url}cuenta.html`); await l.click('.ck button:has-text("Solo necesarias")');
for (const pg of ['privacidad', 'terminos', 'cookies']) {
  await l.goto(`${s.url}${pg}.html`); await l.waitForSelector('h1');
  t(`K20 ${pg}: carga con título, secciones y pie con preferencias`, (await l.locator('h2').count()) >= 5 && (await l.locator('[data-consent-open]').count()) >= 1);
  t(`K21 ${pg}: sin desbordar horizontalmente (desktop)`, await l.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}
await l.goto(`${s.url}privacidad.html`); await l.waitForSelector('.ph');
t('K22 datos del responsable sin completar se ven resaltados como PENDIENTE', (await l.locator('.ph').count()) >= 1);
await l.goto(`${s.url}cookies.html`); await l.click('main [data-consent-open]'); await l.waitForSelector('dialog[open]');
t('K23 el botón de la política abre las preferencias', true);

// --- móvil
const m = await visitor({ viewport: { width: 375, height: 700 } });
await m.goto(s.url); await m.waitForSelector('.ck');
const box = await m.locator('.ck').boundingBox();
t('K24 móvil: banner dentro de la pantalla y sin scroll horizontal', box.x >= 0 && box.x + box.width <= 375 && box.y + box.height <= 700 && await m.evaluate(() => document.documentElement.scrollWidth <= 375));
await m.click('.ck button:has-text("Configurar")'); await m.waitForSelector('dialog[open]');
const d = await m.locator('dialog').boundingBox();
t('K25 móvil: diálogo cabe en la pantalla', d.x >= 0 && d.x + d.width <= 375);
await m.keyboard.press('Escape');
await m.emulateMedia({ reducedMotion: 'reduce' });
t('K26 prefers-reduced-motion: banner sin animación', await m.evaluate(() => getComputedStyle(document.querySelector('.ck')).animationName === 'none'));

t('K27 sin errores JS ni violaciones de CSP', errors.length === 0);
if (errors.length) console.log(errors);
await b.close(); s.close();
console.log(fails ? `${fails} fallaron` : 'Todas las pruebas pasaron');
process.exit(fails ? 1 : 0);
