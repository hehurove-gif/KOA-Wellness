/* ==========================================================================
   KOA — ANIMACIONES DE SCROLL COMPARTIDAS
   Fuente única: KOA-HOME/public/shared/. Autocontenido, sin dependencias.

   · Barra de progreso de lectura (color según el sitio: footer[data-current]).
   · Aparición al scroll de todo lo que lleve data-koa-reveal ("up" por defecto;
     también "left", "right" y "fade"). Los hijos de [data-koa-reveal-group] se
     escalonan solos (60 ms por elemento, máx. 4). Cada bloque aparece una vez.
   · API: window.KOAScroll.observe(elemento) para contenido que se pinta después
     (listas que llegan de una API, el footer compartido, etc.).
   Con "reducir movimiento" no se oculta ni anima nada.
   ========================================================================== */
(function () {
  "use strict";

  var doc = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var ACCENT = { hub: "#e20714", esports: "#8198c5", sports: "#cab834", wellness: "#ab9f7a" };
  var STEP = 60, MAX = 4;

  function currentSite() {
    var f = document.querySelector("footer[data-current]");
    return f ? f.getAttribute("data-current") : (doc.getAttribute("data-koa-site") || "");
  }

  /* ---------- barra de progreso ---------- */
  function progress() {
    if (document.querySelector(".koa-progress")) return;
    var bar = document.createElement("div");
    bar.className = "koa-progress";
    bar.setAttribute("aria-hidden", "true");
    bar.style.setProperty("--koa-progress-color", ACCENT[currentSite()] || ACCENT.hub);
    document.body.appendChild(bar);
    if (window.CSS && CSS.supports && CSS.supports("animation-timeline: scroll()")) return;
    var ticking = false;
    function update() {
      ticking = false;
      var max = doc.scrollHeight - doc.clientHeight;
      bar.style.transform = "scaleX(" + (max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0) + ")";
    }
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener("resize", update);
    update();
  }

  /* ---------- aparición al scroll ---------- */
  var io = null;
  var pending = [];

  function settle(el) {
    el.classList.add("koa-in");
    var done = function () { el.removeEventListener("transitionend", done); };
    el.addEventListener("transitionend", done);
  }

  function reveal(entries) {
    var batch = entries.filter(function (e) { return e.isIntersecting; });
    batch.forEach(function (e, i) {
      var el = e.target;
      var grouped = el.closest("[data-koa-reveal-group]");
      var delay = Math.min(i, MAX) * STEP;
      if (grouped && !el.hasAttribute("data-koa-delay")) {
        var sibs = Array.prototype.filter.call(grouped.querySelectorAll("[data-koa-reveal]"), function (x) { return x.closest("[data-koa-reveal-group]") === grouped; });
        delay = Math.min(sibs.indexOf(el), MAX) * STEP;
      }
      if (el.hasAttribute("data-koa-delay")) delay = parseInt(el.getAttribute("data-koa-delay"), 10) || 0;
      el.style.setProperty("--koa-delay", delay + "ms");
      settle(el);
      io.unobserve(el);
    });
  }

  function observe(el) {
    if (!el || el.__koa) return;
    el.__koa = true;
    if (!io) { pending.push(el); return; }
    io.observe(el);
  }

  function scan(root) {
    (root || document).querySelectorAll("[data-koa-reveal]").forEach(observe);
  }

  function reveals() {
    if (reduce || !("IntersectionObserver" in window)) return;
    io = new IntersectionObserver(reveal, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    doc.classList.add("koa-scroll-on");
    pending.splice(0).forEach(function (el) { io.observe(el); });
    scan();
    /* Seguro: si algo no entra nunca en pantalla en 6 s (p. ej. pestaña en segundo plano), se muestra. */
    setTimeout(function () {
      document.querySelectorAll("[data-koa-reveal]:not(.koa-in)").forEach(function (el) {
        var r = el.getBoundingClientRect();
        if (r.top < window.innerHeight) { el.style.setProperty("--koa-delay", "0ms"); el.classList.add("koa-in"); }
      });
    }, 6000);
  }

  window.KOAScroll = { observe: observe, scan: scan };

  function start() { progress(); reveals(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  /* El footer compartido avisa cuando termina de pintarse. */
  document.addEventListener("koa:footer-ready", function (e) { if (e.target) scan(e.target); });
})();
