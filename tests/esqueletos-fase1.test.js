// Plan de pruebas Esqueletos de carga, Fase 1 — ejecutar: node tests/esqueletos-fase1.test.js
// (docs/PLAN_PRUEBAS_ESQUELETOS_FASE1.md). Para observar el esqueleto de forma determinista se
// bloquea document.fonts.ready; el esqueleto se retira entonces por el timeout de seguridad (3.5 s).
const { chromium } = require('playwright');
const path = require('path');
const url = 'file://' + path.resolve(__dirname, '../public/index.html');
let fails = 0;
const t = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails++; };
const blockFonts = () => Object.defineProperty(document, 'fonts', { value: { ready: new Promise(() => {}) } });
const rects = () => [...document.querySelectorAll('main *, footer *')].filter(e => !e.classList.contains('blob') && !e.closest('.marquee')).map(e => { const r = e.getBoundingClientRect(); const mv = !e.closest('.reveal, .hero-inner, [data-koa-reveal]'); /* .reveal, la entrada del hero y data-koa-reveal animan solo translate/opacity por diseño (no mueven el layout): se compara su tamaño */ return [mv ? Math.round(r.x) : 0, mv ? Math.round(r.y + scrollY) : 0, Math.round(r.width), Math.round(r.height)]; });

(async () => {
  const b = await require('./preconsent.cjs').launch(chromium);

  // --- Con esqueleto activo
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(blockFonts);
  await p.goto(url, { waitUntil: 'load' });
  t('E1 html tiene skel-on mientras carga', await p.evaluate(() => document.documentElement.classList.contains('skel-on')));
  t('E2 body tiene aria-busy="true"', (await p.getAttribute('body', 'aria-busy')) === 'true');
  const total = await p.$$eval('[data-sk]', e => e.length);
  t(`E3 hay esqueletos definidos (${total} >= 50)`, total >= 50);
  t('E4 todos los esqueletos tienen aria-hidden="true"', await p.$$eval('[data-sk]', e => e.every(x => x.getAttribute('aria-hidden') === 'true')));
  const cobertura = await p.evaluate(() => ['.hero h1', '.hero .lead', '.hero .btn', '.disciplines li', '#esencia h2', '.states li', '.stat', '#magic .card', '.offer', '.formula p', '#comunidad .card', '.join h2', '.join-form input', '.join-form button']
    .filter(s => !document.querySelector(s + '[data-sk]')));
  t('E5 cobertura: hero, secciones, tarjetas, formulario y pie con esqueleto ' + JSON.stringify(cobertura), cobertura.length === 0);
  const h1 = await p.$eval('h1', e => { const c = getComputedStyle(e); return [c.color, c.backgroundImage.includes('gradient'), c.animationName, c.webkitMaskImage || c.maskImage]; });
  t('E6 H1 con shimmer (gradiente + animación) y texto transparente', h1[0] === 'rgba(0, 0, 0, 0)' && h1[1] && h1[2] === 'sk-shimmer' && h1[3].includes('gradient'));
  t('E7 contenido real oculto bajo el esqueleto (hijos visibility:hidden)', await p.$eval('.offer .icon', e => getComputedStyle(e).visibility === 'hidden'));
  t('E8 el esqueleto no captura clics (pointer-events:none)', await p.$eval('.hero .btn', e => getComputedStyle(e).pointerEvents === 'none'));
  const antes = await p.evaluate(rects);
  await p.waitForFunction(() => !window.koaSkeleton.isActive(), null, { timeout: 6000 });
  t('E9 timeout de seguridad retira el esqueleto aunque las fuentes no carguen', !(await p.evaluate(() => document.documentElement.classList.contains('skel-on'))));
  t('E10 se retiran aria-busy y aria-hidden', (await p.getAttribute('body', 'aria-busy')) === null && await p.$$eval('[data-sk]', e => e.every(x => !x.hasAttribute('aria-hidden'))));
  const despues = await p.evaluate(rects);
  t('E11 sin layout shift: mismas cajas antes y después', JSON.stringify(antes) === JSON.stringify(despues));
  t('E12 contenido visible tras retirar (H1 con color)', await p.$eval('h1', e => getComputedStyle(e).color !== 'rgba(0, 0, 0, 0)'));
  t('E13 sin errores JS', errors.length === 0);

  // --- Carga normal: se retira al terminar load/fonts sin esperar el timeout
  const n = await b.newPage();
  await n.goto(url);
  await n.waitForFunction(() => !window.koaSkeleton.isActive(), null, { timeout: 6000 });
  t('E14 carga normal retira el esqueleto (load + fuentes)', !(await n.evaluate(() => document.documentElement.classList.contains('skel-on'))));

  // --- Sin JS: nunca oculto
  const ctx = await b.newContext({ javaScriptEnabled: false });
  const nj = await ctx.newPage();
  await nj.goto(url);
  const nojs = await nj.$eval('h1', e => getComputedStyle(e).color) ;
  t('E15 sin JS: el texto del H1 es visible (no transparente)', nojs !== 'rgba(0, 0, 0, 0)' && await nj.$eval('.offer .icon', e => getComputedStyle(e).visibility === 'visible'));

  // --- Movimiento reducido: estático
  const rm = await b.newContext({ reducedMotion: 'reduce' });
  const r = await rm.newPage(); await r.addInitScript(blockFonts); await r.goto(url);
  t('E16 prefers-reduced-motion: esqueleto estático (sin animación)', await r.$eval('h1', e => getComputedStyle(e).animationName === 'none') && await r.evaluate(() => window.koaSkeleton.isActive()));

  // --- Móvil: sin scroll horizontal ni shift con esqueleto
  const m = await b.newPage({ viewport: { width: 375, height: 760 } });
  await m.addInitScript(blockFonts); await m.goto(url);
  const mb = await m.evaluate(rects); const sw = await m.evaluate(() => document.documentElement.scrollWidth);
  await m.waitForFunction(() => !window.koaSkeleton.isActive(), null, { timeout: 6000 });
  t('E17 móvil: sin scroll horizontal y sin layout shift', sw <= 375 && JSON.stringify(mb) === JSON.stringify(await m.evaluate(rects)));
  await p.close();
  const s = await b.newPage({ viewport: { width: 1280, height: 800 } }); await s.addInitScript(blockFonts); await s.goto(url);
  await s.screenshot({ path: path.resolve(__dirname, 'skeleton-desktop.png'), fullPage: true });
  await b.close();
  console.log(fails ? `\n${fails} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
  process.exit(fails ? 1 : 0);
})();
