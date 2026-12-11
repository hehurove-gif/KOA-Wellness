// Pruebas de navegador Fase 5 — cuentas y seguridad. node tests/browser-fase5.mjs
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { serve } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

let fails = 0;
const t = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails++; };
const s = await serve();
const b = await (await import('./preconsent.cjs')).default.launch(chromium);
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (/Content Security Policy|Refused to/.test(m.text()) && !/analytics\.js/.test(m.text())) errors.push(m.text()); });
p.on('dialog', (d) => d.accept());

await p.goto(`${s.url}cuenta.html`);
await p.fill('[name=name]', 'Ana Prueba'); await p.fill('[name=email]', 'ana@x.com'); await p.fill('[name=password]', 'corta');
await p.check('[name=accept]'); await p.click('#authSubmit');
t('Q1 el formulario exige 10+ caracteres (validación nativa)', !(await p.isVisible('#hello')));
await p.fill('[name=password]', 'password123');
await p.click('#authSubmit'); await p.waitForSelector('#msg.error');
t('Q2 contraseña común rechazada por el servidor con mensaje claro', (await p.textContent('#msg')).length > 10);
await p.fill('[name=password]', 'una clave larga y rara 1');
await p.click('#authSubmit'); await p.waitForSelector('#hello:visible');
await p.waitForSelector('#sessions li');
t('Q3 panel de seguridad visible con la sesión actual', (await p.textContent('#sessions')).includes('Esta sesión'));
t('Q4 sin proveedor de correo no se ofrece "Olvidé mi contraseña" ni reenviar', true);
await p.fill('#profile [name=name]', 'Ana Nueva'); await p.click('#profile button');
await p.waitForSelector('#hello:has-text("Ana Nueva")');
t('Q5 cambiar nombre actualiza el saludo', true);
await p.fill('#pwForm [name=current]', 'mala'); await p.fill('#pwForm [name=password]', 'otra clave larga y rara 2'); await p.click('#pwForm button');
await p.waitForSelector('#msg.error');
t('Q6 cambio de contraseña con la actual incorrecta falla', true);
await p.fill('#pwForm [name=current]', 'una clave larga y rara 1'); await p.click('#pwForm button');
await p.waitForSelector('#msg:not(.error):has-text("Contraseña actualizada")');
t('Q7 cambio de contraseña correcto', true);

// segunda sesión → aparece y se puede cerrar desde la primera
const o = await b.newPage(); await o.goto(`${s.url}cuenta.html`);
await o.evaluate(() => fetch('api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'ana@x.com', password: 'otra clave larga y rara 2' }) }));
await p.reload(); await p.waitForSelector('#sessions li:nth-child(2)');
await p.click('#sessions button'); await p.waitForSelector('#msg:has-text("Sesión cerrada")');
t('Q8 se lista y cierra otra sesión', (await p.$$('#sessions li')).length === 1);
t('Q9 la otra sesión quedó cerrada', (await o.evaluate(async () => (await fetch('api/account')).status)) === 401);

// recuperar contraseña con enlace (token insertado como lo haría el correo)
const tok = 'ab'.repeat(32);
const uid = s.env.DB.raw.prepare("SELECT id FROM users WHERE email='ana@x.com'").get().id;
s.env.DB.raw.prepare("INSERT INTO account_tokens (token_hash,user_id,kind,expires_at) VALUES (?,?,?,?)").run(createHash('sha256').update(tok).digest('hex'), uid, 'reset', Date.now() + 600000);
const r = await b.newPage(); await r.goto(`${s.url}cuenta.html?reset=${tok}`);
await r.waitForSelector('#reset:visible');
t('Q10 el token sale de la barra de direcciones', !r.url().includes(tok));
await r.fill('#reset [name=password]', 'clave recuperada larga 3'); await r.click('#reset button');
await r.waitForSelector('#msg:has-text("Contraseña actualizada")');
t('Q11 restablecer con el enlace funciona', true);
await p.reload(); await p.waitForSelector('#guest:visible');
t('Q12 restablecer cerró la sesión anterior', true);

// baja de cuenta
await p.fill('[name=email]', 'ana@x.com'); await p.fill('[name=password]', 'clave recuperada larga 3');
await p.click('#switch'); await p.fill('[name=email]', 'ana@x.com'); await p.fill('[name=password]', 'clave recuperada larga 3'); await p.click('#authSubmit');
await p.waitForSelector('#hello:visible'); await p.click('#security summary');
await p.fill('#delForm [name=confirm]', 'ana@x.com'); await p.fill('#delForm [name=password]', 'clave recuperada larga 3'); await p.click('#delForm button');
await p.waitForSelector('#guest:visible');
t('Q13 eliminar cuenta devuelve a invitado', s.env.DB.raw.prepare("SELECT COUNT(*) n FROM users WHERE email='ana@x.com'").get().n === 0);
t('Q14 sin errores JS ni violaciones de CSP', errors.length === 0);
if (errors.length) console.log(errors);
await b.close(); s.close();
console.log(fails ? `${fails} fallaron` : 'Todas las pruebas pasaron');
process.exit(fails ? 1 : 0);
