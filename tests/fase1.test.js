// Plan de pruebas Fase 1 — ejecutar: node tests/fase1.test.js
const { chromium } = require('playwright');
const path = require('path');
const url = 'file://' + path.resolve(__dirname, '../public/index.html');
let fails = 0;
const t = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails++; };

(async () => {
  const b = await require('./preconsent.cjs').launch(chromium);
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(url);
  t('T1 título contiene KOA Wellness', (await p.title()).includes('KOA Wellness'));
  t('T2 H1 visible', await p.isVisible('h1'));
  for (const id of ['esencia','roh','magic','crear','comunidad','unete'])
    t(`T3 sección #${id} existe`, await p.$('#' + id) !== null);
  t('T4 4 ofertas en "Qué creamos"', (await p.$$('#crear .offer')).length === 4);
  t('T5 5 retornos ROH (energía, claridad, presencia, conexión, vida)', (await p.$$('.stat')).length === 5);
  const bg = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sage-500').trim());
  t('T6 paleta verde pastel cargada', bg === '#7fae76');
  await p.fill('#email', 'malo'); await p.click('.join-form button');
  t('T7 correo inválido muestra error', (await p.textContent('#formMsg')).includes('válido'));
  await p.fill('#email', 'a@b.com'); await p.click('.join-form button');
  t('T8 correo válido muestra gracias', (await p.textContent('#formMsg')).includes('Gracias'));
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(900);
  t('T9 animaciones reveal se activan', (await p.$$('.reveal.visible')).length > 0);
  t('T9b crédito Developed by Hetor enlaza a hetor.dev', (await p.getAttribute('.koa-footer a[href="https://hetor.dev"]','href')) === 'https://hetor.dev' && (await p.textContent('.koa-footer a[href="https://hetor.dev"]')) === 'Hetor');
  const sitios = await p.$$eval('.koa-footer__site', as => as.map(a => [a.querySelector('.koa-footer__site-name').textContent.trim(), a.getAttribute('href'), a.getAttribute('aria-current')]));
  t('T9c el pie enlaza el ecosistema: HUB, eSPORTS, SPORTS y WELLNESS',
    JSON.stringify(sitios.map(x => x.slice(0, 2))) === JSON.stringify([['KOA HUB', 'https://koa-hub.com/'], ['KOA eSPORTS', 'https://koa-hub.com/esports/'], ['KOA XHOCK', 'https://koa-hub.com/Xhock/'], ['KOA WELLNESS', '#top']]));
  t('T9d el enlace de esta página está marcado (aria-current) y el ancla #top existe', sitios.filter(x => x[2] === 'page').length === 1 && sitios[3][2] === 'page' && await p.$('#top') !== null);
  t('T10 sin errores JS', errors.length === 0);
  await p.screenshot({ path: path.resolve(__dirname, 'desktop.png'), fullPage: true });

  const m = await b.newPage({ viewport: { width: 375, height: 760 } });
  await m.goto(url);
  t('T11 móvil sin scroll horizontal', await m.evaluate(() => document.documentElement.scrollWidth <= 375));
  t('T12 menú móvil oculto al inicio', !(await m.isVisible('#menu')));
  await m.click('.nav-toggle');
  t('T13 menú móvil abre', await m.isVisible('#menu'));
  await m.screenshot({ path: path.resolve(__dirname, 'mobile.png') });
  await b.close();
  console.log(fails ? `\n${fails} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
  process.exit(fails ? 1 : 0);
})();
