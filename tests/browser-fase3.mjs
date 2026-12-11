// Pruebas de navegador Fase 3: el QR del boleto se genera, y la "cámara" (simulada con ese mismo QR) lo lee.
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { serve } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

let fails = 0;
const t = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails++; };
const s = await serve();
s.env.DB.raw.prepare(`INSERT INTO posts (id,type,title,price,published,created_at,updated_at) VALUES ('e1','platica','Plática de sueño',0,1,'x','x')`).run();
const b = await (await import('./preconsent.cjs')).default.launch(chromium);
const user = await (await b.newContext({ viewport: { width: 375, height: 800 } })).newPage();
const errors = []; user.on('pageerror', (e) => errors.push(e.message));
await user.goto(`${s.url}cuenta.html?evento=e1`);
await user.fill('[name=name]', '=Lu Pérez'); await user.fill('[name=email]', 'lu@x.com'); await user.fill('[name=password]', 'secreto123'); await user.check('[name=accept]'); await user.click('#authSubmit');
await user.click('button:has-text("Inscribirme gratis")');
await user.waitForSelector('canvas.qr');
await user.addScriptTag({ url: 'vendor/jsQR.js' });
const [read, png] = await user.$eval('canvas.qr', (c) => [window.jsQR(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data, c.toDataURL()]);
t('S1 el QR con logo se puede leer', /^KOAW:[\w-]+$/.test(read ?? ''));
await user.screenshot({ path: new URL('qr.png', import.meta.url).pathname, fullPage: true });

const ctx = await b.newContext({ viewport: { width: 375, height: 800 }, acceptDownloads: true });
const admin = await ctx.newPage(); admin.on('pageerror', (e) => errors.push(e.message));
await admin.addInitScript((src) => {
  navigator.mediaDevices.getUserMedia = async () => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 600;
    const g = c.getContext('2d');
    setInterval(() => { g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 600); g.drawImage(img, 50, 50, 500, 500); }, 50);
    return c.captureStream(20);
  };
}, png);
await admin.goto(`${s.url}cuenta.html`);
await admin.click('#switch'); await admin.click('#switch');
await admin.fill('[name=name]', 'Admin'); await admin.fill('[name=email]', 'a@koa.mx'); await admin.fill('[name=password]', 'secreto123'); await admin.check('[name=accept]'); await admin.click('#authSubmit');
await admin.waitForSelector('#hello:visible');
s.env.DB.raw.prepare("UPDATE users SET role='admin' WHERE email='a@koa.mx'").run();
await admin.goto(`${s.url}asistencia.html?evento=e1`);
await admin.waitForSelector('text=lu@x.com');
t('S2 lista de nombres por evento', (await admin.textContent('#count')).includes('1 con boleto · 0 ya entraron'));
await admin.click('#scan');
await admin.waitForSelector('.result[data-result="ok"]', { timeout: 15000 });
t('S3 la cámara lee el QR y registra la entrada', (await admin.textContent('#result')).includes('Lu Pérez'));
await admin.waitForSelector('text=1 ya entraron');
await admin.waitForTimeout(1500);
t('S4 el mismo QR a la vista no se reenvía', (await admin.getAttribute('#result', 'data-result')) === 'ok');
await admin.click('#scan');
const [dl] = await Promise.all([admin.waitForEvent('download'), admin.click('#csv')]);
const csv = await readFile(await dl.path(), 'utf8');
t('S5 CSV con la persona y sin fórmulas ejecutables', csv.includes(`"'=Lu Pérez","lu@x.com"`));
t('S6 móvil sin scroll horizontal y sin errores JS', await admin.evaluate(() => document.documentElement.scrollWidth <= 375) && errors.length === 0);
await admin.screenshot({ path: new URL('asistencia.png', import.meta.url).pathname, fullPage: true });
await b.close(); s.close();
console.log(fails ? `${fails} fallaron` : 'Todas las pruebas pasaron');
process.exit(fails ? 1 : 0);
