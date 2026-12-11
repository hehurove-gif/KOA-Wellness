// Consentimiento de cookies configurable (LFPDPPP / buenas prácticas). Sin dependencias.
// Categorías: necesarias (siempre activas), analitica (analítica KOA) y terceros (Google: acceso con cuenta de Google).
// API: KOAConsent.has('analitica'|'terceros') · .get() · .set({analitica,terceros}) · .open() · evento window 'koa:consent'.
(function () {
  'use strict';
  var KEY = 'koaw_consent', VERSION = 1, MAX_AGE = 365 * 864e5;
  var me = document.currentScript;
  var ANALYTICS_SRC = (me && me.dataset.analytics) || '/js/analytics.js';
  var CATS = [
    { id: 'necesarias', locked: true, title: 'Necesarias', text: 'Mantienen tu sesión iniciada, la seguridad y esta misma elección. Sin ellas el sitio no funciona; no se pueden desactivar.' },
    { id: 'analitica', title: 'Analítica', text: 'Nos dicen qué secciones se visitan para mejorar el sitio (analítica del ecosistema KOA). Se cargan solo si las aceptas.' },
    { id: 'terceros', title: 'Servicios de terceros', text: 'Acceso con Google: Google puede guardar sus propias cookies al mostrar el botón. Se carga solo si lo aceptas o al usar "Continuar con Google".' },
  ];

  function read() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!s || s.v !== VERSION || !s.ts || Date.now() - s.ts > MAX_AGE) return null;
      return s;
    } catch (e) { return null; }
  }
  var memory = null; // si el navegador bloquea localStorage, la elección vale durante la visita
  var state = read();
  var loaded = false;

  function save(choice) {
    state = { v: VERSION, ts: Date.now(), analitica: !!choice.analitica, terceros: !!choice.terceros };
    memory = state;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* queda en memoria */ }
    apply();
    window.dispatchEvent(new CustomEvent('koa:consent', { detail: state }));
  }
  function apply() {
    if (state && state.analitica && !loaded) {
      loaded = true;
      var s = document.createElement('script'); s.src = ANALYTICS_SRC; s.defer = true; document.head.appendChild(s);
    }
  }
  function has(cat) { var s = state || memory; return cat === 'necesarias' || !!(s && s[cat]); }

  var h = function (tag, props) {
    var n = document.createElement(tag), i;
    for (i in props) if (props.hasOwnProperty(i)) n[i] = props[i];
    for (i = 2; i < arguments.length; i++) if (arguments[i]) n.append(arguments[i]);
    return n;
  };
  var banner = null, dlg = null;

  function closeBanner() { if (banner) { var b = banner; banner = null; b.classList.add('ck--out'); setTimeout(function () { b.remove(); }, 200); } }
  function decide(analitica, terceros) {
    var hadAnalytics = loaded && !analitica;
    save({ analitica: analitica, terceros: terceros });
    closeBanner();
    if (dlg && dlg.open) dlg.close();
    if (hadAnalytics) location.reload(); // lo ya cargado no se puede "descargar": se recarga sin analítica
  }
  var btn = function (text, cls, fn) { var b = h('button', { type: 'button', className: 'btn btn-sm ' + cls, textContent: text }); b.onclick = fn; return b; };
  var legalLinks = function () {
    return h('a', { href: 'cookies.html', textContent: 'Política de cookies' });
  };

  function showBanner() {
    if (banner || state) return;
    banner = h('div', { className: 'ck', role: 'region', 'aria-label': 'Preferencias de cookies' },
      h('p', { className: 'ck-text' }, 'Usamos cookies necesarias para que el sitio funcione. Las de analítica y de terceros (Google) solo si tú lo decides. ', legalLinks(), '.'),
      h('div', { className: 'ck-actions' },
        btn('Solo necesarias', 'btn-ghost', function () { decide(false, false); }),
        btn('Configurar', 'btn-ghost', openDialog),
        btn('Aceptar todas', '', function () { decide(true, true); })));
    document.body.appendChild(banner);
  }

  function openDialog() {
    if (dlg) dlg.remove();
    var cur = state || memory || {};
    var boxes = {};
    var rows = CATS.map(function (c) {
      var input = h('input', { type: 'checkbox', checked: c.locked || !!cur[c.id], disabled: !!c.locked, id: 'ck-' + c.id });
      boxes[c.id] = input;
      return h('div', { className: 'ck-row' }, h('label', { htmlFor: 'ck-' + c.id }, input, h('strong', { textContent: ' ' + c.title + (c.locked ? ' (siempre activas)' : '') })), h('p', { textContent: c.text }));
    });
    var close = btn('Cerrar', 'btn-ghost', function () { dlg.close(); });
    dlg = h('dialog', { className: 'ck-dialog', 'aria-labelledby': 'ck-title' },
      h('h2', { id: 'ck-title', textContent: 'Preferencias de cookies' }),
      h('p', { textContent: 'Elige qué categorías permites. Puedes cambiarlo cuando quieras desde "Preferencias de cookies" al pie de la página.' }),
      h.apply(null, ['div', {}].concat(rows)),
      h('p', {}, legalLinks()),
      h('div', { className: 'ck-actions' }, close,
        btn('Solo necesarias', 'btn-ghost', function () { decide(false, false); }),
        btn('Guardar mi elección', '', function () { decide(boxes.analitica.checked, boxes.terceros.checked); }),
        btn('Aceptar todas', '', function () { decide(true, true); })));
    dlg.addEventListener('close', function () { dlg.remove(); dlg = null; });
    document.body.appendChild(dlg);
    dlg.showModal();
  }

  window.KOAConsent = { has: has, get: function () { return state || memory; }, set: function (c) { save({ analitica: c.analitica ?? has('analitica'), terceros: c.terceros ?? has('terceros') }); closeBanner(); }, open: openDialog };

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-consent-open]');
    if (t) { e.preventDefault(); openDialog(); }
  });
  apply();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showBanner); else showBanner();
})();
