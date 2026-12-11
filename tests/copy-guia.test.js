// Plan de pruebas: copy de la guía de contenido (docs/PLAN_PRUEBAS_COPY_GUIA.md) — node tests/copy-guia.test.js
const { chromium } = require('playwright');
const path = require('path');
const url = 'file://' + path.resolve(__dirname, '../public/index.html');
let fails = 0;
const t = (name, ok) => { console.log((ok ? 'PASS ' : 'FAIL ') + name); if (!ok) fails++; };
const DIMS = [['Mente', 'Tu atención también se entrena, como un músculo.'], ['Emociones', 'Siéntelo todo, sin quedarte a vivir ahí.'], ['Cuerpo y movimiento', 'Muévete por gusto y duerme como se debe.'], ['Nutrición', 'Comida que te da energía, no culpa.'], ['Salud médica', 'Prevención, chequeos y decisiones informadas.'], ['Entorno', 'Tu casa, tu trabajo y tu ciudad también te habitan.'], ['Relaciones', 'La gente correcta también es medicina.'], ['Momento de vida', 'Cambios, pausas y nuevos comienzos.'], ['Propósito', 'Saber para qué te levantas.'], ['Finanzas', 'Tranquilidad para enfrentar cambios e imprevistos.']];

(async () => {
  const b = await require('./preconsent.cjs').launch(chromium);
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(url);
  await p.waitForFunction(() => !window.koaSkeleton.isActive(), null, { timeout: 6000 });
  const txt = (sel) => p.$eval(sel, e => { const c = e.cloneNode(true); c.querySelectorAll('br').forEach(x => x.replaceWith(' ')); return c.textContent.replace(/\s+/g, ' ').trim(); });

  // Hero
  t('C1 etiqueta superior: Return On Health (ROH)', (await txt('.hero .eyebrow')) === 'Return On Health (ROH)');
  t('C2 titular: Súbele a tu vida.', (await txt('h1')) === 'Súbele a tu vida.');
  t('C3 bajada: The science of feeling alive.', (await txt('.hero .tagline')) === 'The science of feeling alive.');
  t('C4 apoyo con Bienestar en alta definición', (await txt('.hero .lead')).startsWith('Bienestar en alta definición. Ciencia, rituales y comunidad para convertir tu salud en el activo más rentable de tu vida.'));
  t('C5 botones del hero: "Explora las experiencias" y "Únete a la tribu"', JSON.stringify(await p.$$eval('.hero .cta-row a', a => a.map(x => [x.textContent.trim(), x.getAttribute('href')]))) === JSON.stringify([['Explora las experiencias', '#agenda'], ['Únete a la tribu', '#unete']]));
  t('C6 descriptor "Bienestar en alta definición" bajo el logo', (await txt('.nav .brand-desc')) === 'Bienestar en alta definición');
  t('C7 el título de la pestaña incluye el slogan', (await p.title()).includes('Súbele a tu vida'));

  // Texto de bienvenida y ROH
  t('C8 "Respira. Ya llegaste." y la idea del activo más rentable', (await txt('#respira h2')) === 'Respira. Ya llegaste.' && (await txt('#respira')).includes('A eso le llamamos Return On Health.'));
  t('C9 "Lo que inviertes en ti, regresa multiplicado"', (await txt('#roh h3.sub')) === 'Lo que inviertes en ti, regresa multiplicado');
  t('C10 cinco retornos en orden', JSON.stringify(await p.$$eval('#roh .stat', e => e.map(x => x.textContent.replace('+', '').trim()))) === JSON.stringify(['Energía', 'Claridad', 'Presencia', 'Conexión', 'Vida']));
  const dims = await p.$$eval('#roh .dim', e => e.map(x => [x.querySelector('h3').textContent, x.querySelector('p').textContent]));
  t('C11 las 10 dimensiones con su microcopy exacto', JSON.stringify(dims) === JSON.stringify(DIMS));

  // Súbele
  const sub = await p.$$eval('#subele .subele', e => e.map(x => [x.querySelector('.eyebrow').textContent, x.querySelector('h3').textContent, x.querySelector('p:last-child').textContent]));
  t('C12 campaña Súbele: 4 frases con su dimensión', JSON.stringify(sub) === JSON.stringify([['Definición', 'Súbele la definición.', 'Claridad mental'], ['Volumen', 'Súbele el volumen.', 'Energía'], ['Color', 'Súbele el color.', 'Emociones'], ['Nivel', 'Súbele el nivel.', 'Rendimiento']]));

  // Magia moderna y longevidad
  const magic = await txt('#magic');
  t('C13 magia moderna: tres disciplinas, longevidad, antiaging y biohacking', ['Wellness, Neuroperformance y Behavioural Science', 'longevidad', 'antiaging', 'biohacking'].every(k => magic.includes(k)));
  t('C14 "ponerle vida a tus años" y "con calma, con música y con carcajadas"', magic.includes('ponerle vida a tus años') && magic.includes('con calma, con música y con carcajadas'));
  t('C15 "Lo que vas a encontrar aquí": 4 elementos', (await p.$$('#encontraras .offer')).length === 4 && (await txt('#encontraras')).includes('Conferencias con especialistas que explican sin complicar'));

  // Menú por trabajo
  const menu = await p.$$eval('#menu a', a => a.map(x => [x.textContent.trim(), x.getAttribute('href')]));
  // Actualizado con el doc "KOA Wellness página": el menú suma Agentes Wellness y Empresas (docs/PLAN_PRUEBAS_DOC_PAGINA.md)
  t('C16 menú: Experiencias, Comunidad, Agentes Wellness, Tienda, Blog, Nosotros, Empresas', JSON.stringify(menu.slice(0, 7)) === JSON.stringify([['Experiencias', '#agenda'], ['Comunidad', '#comunidad'], ['Agentes Wellness', '#agentes'], ['Tienda', '#tienda'], ['Blog', '#blog'], ['Nosotros', '#nosotros'], ['Empresas', '#empresas']]));
  t('C17 cada ancla del menú apunta a una sección existente', (await p.$$eval('#menu a[href^="#"]', a => a.map(x => !!document.querySelector(x.getAttribute('href'))))).every(Boolean));
  t('C18 Experiencias mantiene la agenda dinámica (#posts) y su acción', await p.$('#agenda #posts') !== null && (await txt('#agenda')).includes('Registrarse, pagar o apartar lugar'));
  t('C19 Comunidad: Vuélvete parte de KOA; Blog: newsletter gratis; Nosotros: aliado', (await txt('#comunidad')).includes('Vuélvete parte de KOA') && (await txt('#blog')).includes('newsletter gratis') && (await txt('#nosotros')).includes('aplicar como aliado'));
  t('C20 Tienda: KOA Rituals con productos digitales y tarjetas de regalo', (await txt('#tienda')).includes('KOA Rituals') && (await txt('#tienda')).includes('tarjetas de regalo'));
  t('C21 Nosotros: significado de KOA y los dos despertares', (await txt('#nosotros')).includes('"guerrero valiente" en hawaiano') && (await txt('#nosotros')).includes('cama de hospital'));
  t('C22 "Quédate un rato" con Tulum y botón "Únete a la tribu"', (await txt('#unete h2')) === 'Quédate un rato' && (await txt('#unete')).includes('una semana en Tulum') && (await txt('#unete button')) === 'Únete a la tribu');

  // Identidad y tono
  t('C23 Nearo Rounded es la primera fuente de títulos', await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--font-title').trim().startsWith('"Nearo Rounded"')));
  t('C24 el texto de párrafo NO usa Nearo Rounded', await p.$eval('.prose p', e => !getComputedStyle(e).fontFamily.includes('Nearo')));
  t('C25 títulos h1-h3 usan la fuente de título', await p.$$eval('main h1, main h2, main h3', e => e.every(x => getComputedStyle(x).fontFamily.includes('Nearo Rounded'))));
  t('C26 sin errores JS', errors.length === 0);

  // Responsive
  for (const w of [1440, 1024, 768, 390, 360]) {
    const m = await b.newPage({ viewport: { width: w, height: 800 } });
    await m.goto(url);
    t(`C27 ${w}px sin scroll horizontal`, await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (w === 390) { await m.screenshot({ path: path.resolve(__dirname, 'copy-mobile.png'), fullPage: true }); }
    await m.close();
  }
  await p.screenshot({ path: path.resolve(__dirname, 'copy-desktop.png'), fullPage: true });
  await b.close();
  console.log(fails ? `\n${fails} prueba(s) fallaron` : '\nTodas las pruebas pasaron');
  process.exit(fails ? 1 : 0);
})();
