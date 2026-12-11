// Plan de pruebas del doc "KOA Wellness página" — node tests/doc-pagina.test.mjs (docs/PLAN_PRUEBAS_DOC_PAGINA.md)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { serve } from './server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

let fails = 0;
const t = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails++; };
const css = readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');
const ready = (p) => p.waitForFunction(() => !window.koaSkeleton.isActive(), null, { timeout: 6000 });
const txt = (p, sel) => p.$eval(sel, (e) => e.textContent.replace(/\s+/g, ' ').trim());

const s = await serve();
const b = await (await import('./preconsent.cjs')).default.launch(chromium);
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = []; p.on('pageerror', (e) => errors.push(e.message));

// --- Sin publicaciones
await p.goto(s.url); await ready(p);
t('D4 sin publicaciones: mensaje inicial y sin botón "Ver todas"', (await txt(p, '#posts')).includes('Muy pronto publicaremos') && !(await p.isVisible('#postsToggle')));

// --- Menú y orden
const menu = await p.$$eval('#menu a', (a) => a.map((x) => [x.textContent.trim(), x.getAttribute('href')]));
t('D1 menú en el orden del doc', JSON.stringify(menu.slice(0, 7)) === JSON.stringify([['Experiencias', '#agenda'], ['Comunidad', '#comunidad'], ['Agentes Wellness', '#agentes'], ['Tienda', '#tienda'], ['Blog', '#blog'], ['Nosotros', '#nosotros'], ['Empresas', '#empresas']])
  && menu[7][0] === 'Mi cuenta' && menu[8][0] === 'Únete');
t('D1b cada ancla del menú existe', (await p.$$eval('#menu a[href^="#"]', (a) => a.map((x) => !!document.querySelector(x.getAttribute('href'))))).every(Boolean));
const tops = await p.$$eval('#agenda,#comunidad,#agentes,#tienda,#blog,#nosotros,#empresas,#unete', (e) => e.map((x) => x.getBoundingClientRect().top + scrollY));
t('D2 secciones en el mismo orden que el menú', tops.every((v, i) => i === 0 || v > tops[i - 1]));

// --- Contenido por sección
t('D5 Experiencias lista Branding Personal, NeuroJOY y Re:Live', await p.$$eval('#agenda .xp h3', (e) => JSON.stringify(e.map((x) => x.textContent))) === JSON.stringify(['Branding Personal para agentes de la salud', 'NeuroJOY', 'Re:Live']));
const com = await txt(p, '#comunidad');
t('D6 Comunidad: 3 beneficios, mensual o anual y "Vuélvete parte de KOA"', (await p.$$('#comunidad .benefit')).length === 3 && ['Contenido exclusivo', 'Sesiones en vivo', 'Comunidad'].every((k) => com.includes(k)) && com.includes('mensual o anual') && com.includes('Vuélvete parte de KOA'));
const ag = await txt(p, '#agentes');
t('D7 Agentes Wellness: solicitud y entrevista, aprobación, pago único o suscripción', ['Solicitud y entrevista', 'Solo con aprobación', 'Pago único o suscripción', 'Membresía para guías'].every((k) => ag.includes(k)) && (await p.$$('#agentes .step')).length === 3);
const em = await txt(p, '#empresas');
t('D8 Empresas: 4 planes y "Agendar un diagnóstico"', (await p.$$('#empresas .offer')).length === 4 && ['Programas a la medida', 'in-company', 'Team building', 'Retiros privados', 'Agendar un diagnóstico', 'Diagnóstico y propuesta a la medida'].every((k) => em.includes(k)));
t('D9 Tienda 3 tarjetas y Blog 3 tarjetas', (await p.$$('#tienda .shop')).length === 3 && (await p.$$('#blog .blog-soon')).length === 3 && (await txt(p, '#tienda')).includes('Tarjetas de regalo'));
const why = await p.$$eval('#nosotros .why p:not(:has(a)):nth-child(-n+3)', (e) => e.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
t('D10 Por qué existimos en 3 líneas', why.length === 3 && why[0] === 'KOA significa "guerrero valiente" en hawaiano.' && why[1].startsWith('Nacimos de dos despertares:') && why[2].startsWith('Los dos nos enseñaron lo mismo:'));

// --- Footer compartido
await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(900);
const f = await p.$$eval('.koa-footer__site', (a) => a.map((x) => [x.querySelector('.koa-footer__site-name').textContent.trim(), x.querySelector('img').complete && x.querySelector('img').naturalWidth > 0]));
t('D11 footer compartido: data-current=wellness, 4 sitios con logo, redes y crédito', (await p.getAttribute('footer', 'data-current')) === 'wellness' && f.length === 4 && f.every((x) => x[1])
  && (await p.$$('.koa-footer__social-row')).length === 4 && (await txt(p, '.koa-footer__credit')).includes('Hetor') && (await p.$('footer.koa-footer .koa-footer__grid')) !== null);

// --- Movimiento
const hero = await p.$$eval('.hero-inner > *', (e) => e.map((x) => getComputedStyle(x).animationName));
t('D12 hero con entrada escalonada (rise)', hero.length >= 5 && hero.every((n) => n === 'rise'));
const r = await b.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
await r.goto(s.url); await ready(r);
const rm = await r.evaluate(() => ({ hero: [...document.querySelectorAll('.hero-inner > *')].map((x) => getComputedStyle(x).animationName), hidden: [...document.querySelectorAll('.reveal, [data-koa-reveal]')].filter((x) => getComputedStyle(x).opacity === '0').length }));
t('D12b reducir movimiento: sin animaciones y nada oculto', rm.hero.every((n) => n === 'none') && rm.hidden === 0);
const ctx = await b.newContext({ javaScriptEnabled: false });
const nj = await ctx.newPage(); await nj.goto(s.url); await nj.waitForTimeout(1200); // deja terminar la entrada del hero
t('D13 sin JavaScript todo el contenido es visible', await nj.evaluate(() => [...document.querySelectorAll('main section *')].every((x) => getComputedStyle(x).opacity !== '0')));
const sinGate = css.replace(/@media \(hover:hover\) and \(pointer:fine\)\{[\s\S]*?\n\}/, '');
t('D14 sin "transition: all" ni ease-in; ningún hover con transform fuera de (hover:hover) and (pointer:fine)',
  !/transition:\s*all/.test(css) && !/ease-in[^-o]/.test(css.replace(/ease-in-out/g, '')) && !/:hover\{[^}]*transform:translate/.test(sinGate) && /@media \(hover:hover\) and \(pointer:fine\)\{[^@]*\.card:hover\{transform:translateY/.test(css));

// --- Con publicaciones
const ins = s.env.DB.raw.prepare(`INSERT INTO posts (id,type,title,description,starts_at,location,price,image_url,access_info,published,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,1,'2026-01-01T00:00:00Z','2026-01-01T00:00:00Z')`);
for (let i = 1; i <= 6; i++) ins.run('id' + i, 'curso', 'Experiencia ' + i, 'Descripción ' + i, `2027-0${i}-10T10:00`, 'Tulum', 0, '', '');
await p.goto(s.url); await p.waitForSelector('#posts .post');
const cards = await p.$$eval('#posts .post', (e) => e.map((x) => [x.classList.contains('featured'), x.querySelector('h3').textContent]));
t('D3 una destacada ("Próxima") + 3 siguientes en orden de fecha', cards.length === 4 && cards[0][0] && cards.slice(1).every((c) => !c[0]) && cards.map((c) => c[1]).join() === 'Experiencia 1,Experiencia 2,Experiencia 3,Experiencia 4'
  && (await txt(p, '#posts .featured .badge')) === 'Próxima');
t('D3b el resto queda oculto tras "Ver todas las experiencias"', !(await p.isVisible('#postsMore')) && (await p.isVisible('#postsToggle')));
await p.click('#postsToggle');
t('D3c al pulsar se ven las otras 2 y aria-expanded=true', (await p.$$('#postsMore .post')).length === 2 && await p.isVisible('#postsMore') && (await p.getAttribute('#postsToggle', 'aria-expanded')) === 'true');
await p.click('#postsToggle');
t('D3d vuelve a ocultarse', !(await p.isVisible('#postsMore')) && (await p.getAttribute('#postsToggle', 'aria-expanded')) === 'false');

// --- Responsive
const navRows = await p.$$eval('#menu a:not(.btn)', (a) => new Set(a.map((x) => Math.round(x.getBoundingClientRect().top))).size);
t('D15 menú en una sola fila a 1280 px', navRows === 1 && !(await p.isVisible('.nav-toggle')));
for (const w of [1440, 1280, 1180, 1024, 768, 390]) {
  const m = await b.newPage({ viewport: { width: w, height: 800 } });
  await m.goto(s.url); await ready(m);
  t(`D15 ${w}px sin scroll horizontal${w <= 1180 ? ' y con botón de menú' : ''}`, await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && (w > 1180 || await m.isVisible('.nav-toggle')));
  await m.close();
}
t('D16 sin errores JS', errors.length === 0);
await b.close(); s.close();
console.log(fails ? `\n${fails} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
process.exit(fails ? 1 : 0);
