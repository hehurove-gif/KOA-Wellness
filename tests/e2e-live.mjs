// E2E real: wrangler dev (workerd + Durable Object + D1 local) + Playwright. node tests/e2e-live.mjs
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

let fails = 0;
const t = (name, ok, extra = '') => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ` ${extra}`)); if (!ok) fails++; };
const dir = mkdtempSync(join(tmpdir(), 'koaw-e2e-'));
const PORT = 8799, URLB = `http://localhost:${PORT}/`;
writeFileSync('.dev.vars', 'SESSION_SECRET=e2e-secreto-largo-para-pruebas-0123456789abcdef\nADMIN_EMAILS=admin@koa.mx\n');
const sh = (c) => execSync(c, { stdio: 'pipe', encoding: 'utf8' });
sh(`npx wrangler d1 migrations apply koa-wellness --local -c wrangler.dev.jsonc --persist-to ${dir}`);
const proc = spawn('npx', ['wrangler', 'dev', '-c', 'wrangler.dev.jsonc', '--local', '--persist-to', dir, '--port', String(PORT)], { stdio: 'pipe' });
let log = ''; proc.stdout.on('data', (d) => (log += d)); proc.stderr.on('data', (d) => (log += d));
const cleanup = () => { proc.kill('SIGTERM'); try { rmSync('.dev.vars'); rmSync(dir, { recursive: true, force: true }); } catch {} };
try {
  for (let i = 0; i < 120 && !/Ready on/.test(log); i++) await new Promise((r) => setTimeout(r, 500));
  if (!/Ready on/.test(log)) throw new Error('wrangler no arrancó:\n' + log.slice(-800));

  const b = await (await import('./preconsent.cjs')).default.launch(chromium);
  const mk = async () => { const c = await b.newContext(); const p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => { if (/Content Security Policy|Refused to/.test(m.text()) && !/analytics\.js/.test(m.text())) p.errors.push(m.text()); }); return p; };
  const post = (p, path, body, origin = URLB.slice(0, -1)) => p.evaluate(async ([path, body]) => { const r = await fetch(`api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(path === 'register' ? { ...body, accept: true } : body) }); return { status: r.status, data: await r.json().catch(() => null) }; }, [path, body]);

  // Admin (primer correo en ADMIN_EMAILS que se registra con contraseña no es admin: se promueve por D1 local)
  const admin = await mk(); await admin.goto(`${URLB}cuenta.html`);
  t('W0 cabeceras CSP presentes', !!(await admin.request.get(URLB)).headers()['content-security-policy']);
  const reg = await post(admin, 'register', { name: 'Admin', email: 'admin@koa.mx', password: 'una clave larga y rara 1' });
  t('W1 registro 201 con cookies JWT + sesión', reg.status === 201, JSON.stringify(reg));
  sh(`npx wrangler d1 execute koa-wellness --local -c wrangler.dev.jsonc --persist-to ${dir} --command "UPDATE users SET role='admin'"`);
  await admin.goto(`${URLB}admin.html`); await admin.waitForSelector('#form:visible', { timeout: 15000 });
  t('W2 panel admin abre con la sesión', true);

  // Visitante en la agenda pública
  const guest = await mk(); await guest.goto(URLB);
  await guest.waitForTimeout(1500);
  const before = await guest.locator('#posts .post').count();
  await admin.fill('[name=title]', 'Conferencia en vivo'); await admin.fill('[name=speaker]', 'Dra. Prueba'); await admin.check('[name=published]');
  await admin.fill('[name=starts_at]', '2099-05-01T10:00'); await admin.click('#form button:has-text("Guardar")');
  await guest.waitForSelector('#posts .post:has-text("Conferencia en vivo")', { timeout: 10000 }).then(() => t('W3 la agenda pública se actualiza sin recargar (WebSocket)', before === 0), () => t('W3 la agenda pública se actualiza sin recargar (WebSocket)', false, 'no llegó el evento'));
  t('W4 sin violaciones de CSP ni errores JS', guest.errors.length === 0 && admin.errors.length === 0, JSON.stringify([...guest.errors, ...admin.errors]));

  // Canal admin: el admin recibe check-in en vivo en asistencia.html
  const door = await mk(); await door.goto(`${URLB}cuenta.html`);
  const cl = await post(door, 'register', { name: 'Persona Cliente', email: 'cli@x.com', password: 'otra clave larga y rara 2' });
  const id = await guest.evaluate(async () => (await (await fetch('api/posts')).json()).posts[0].id);
  await post(door, 'checkout', { postId: id });
  const att = await mk(); await att.context().addCookies(await admin.context().cookies());
  await att.goto(`${URLB}asistencia.html?evento=${id}`); await att.waitForSelector('#list article', { timeout: 10000 });
  t('W5 asistencia lista al inscrito', (await att.textContent('#list')).includes('Persona Cliente'));
  const code = await door.evaluate(async () => (await (await fetch('api/tickets')).json()).tickets[0].code);
  await admin.evaluate(async ([id, code]) => fetch('api/admin/checkin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ postId: id, code }) }), [id, code]);
  await att.waitForSelector('#list article:has-text("Entró")', { timeout: 10000 }).then(() => t('W6 la entrada aparece en vivo en la lista de asistencia', true), () => t('W6 la entrada aparece en vivo en la lista de asistencia', false));

  // Seguridad del canal
  const ws = (page, path, origin) => page.evaluate(([p, o]) => new Promise((res) => { const w = new WebSocket(p); w.onopen = () => { w.close(); res('open'); }; w.onerror = () => res('error'); }), [path, origin]);
  t('W7 cliente sin admin no abre el canal admin', (await ws(door, `ws://localhost:${PORT}/api/live?channel=admin`)) === 'error');
  t('W8 anónimo no abre el canal admin', (await ws(guest, `ws://localhost:${PORT}/api/live?channel=admin`)) === 'error');
  t('W9 anónimo sí abre el canal público', (await ws(guest, `ws://localhost:${PORT}/api/live?channel=public`)) === 'open');
  const evil = await b.newContext(); const ep = await evil.newPage(); await ep.goto('http://127.0.0.1:' + PORT + '/wellness-ajeno-no-existe').catch(() => {});
  t('W10 origen distinto: el WebSocket se rechaza (CSWSH)', (await ws(ep, `ws://localhost:${PORT}/api/live?channel=public`)) === 'error');
  // Revocar sesión admin → el canal admin se cierra para nuevas conexiones
  await admin.evaluate(() => fetch('api/logout', { method: 'POST' }));
  t('W11 tras cerrar sesión, el canal admin ya no abre', (await ws(admin, `ws://localhost:${PORT}/api/live?channel=admin`)) === 'error');
  await b.close();
} catch (e) { console.error(e); fails++; }
cleanup();
console.log(fails ? `${fails} fallaron` : 'Todas las pruebas pasaron');
process.exit(fails ? 1 : 0);
