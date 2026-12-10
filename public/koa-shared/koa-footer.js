/* ==========================================================================
   KOA — FOOTER COMPARTIDO (HUB, eSPORTS, XHOCK, WELLNESS)
   Fuente única: KOA-HOME/public/shared/. Se copia tal cual a cada sitio.

   Uso en cada página:
     <footer class="koa-footer" data-koa-footer data-current="hub|esports|sports|wellness">
       ...enlaces de respaldo (se ven sin JS y para buscadores)...
       <nav data-koa-legal>...</nav>   ← opcional: enlaces legales propios del sitio
     </footer>
     <link rel="stylesheet" href="…/koa-footer.css">
     <script src="…/koa-footer.js" defer></script>

   Los logos se buscan junto a este archivo (img/). El idioma sale de <html lang>
   (es, en, ja) y se actualiza solo si el sitio cambia ese atributo.
   ========================================================================== */
(function () {
  "use strict";

  var host = document.querySelector("footer[data-koa-footer]");
  if (!host) return;

  var script = document.currentScript;
  var BASE = script && script.src ? script.src.replace(/[^/]*$/, "") : "/shared/";
  var IMG = BASE + "img/";

  var SITES = [
    { id: "hub", url: "https://koa-hub.com/", name: "KOA HUB", logo: "koa-logo-blanco.png" },
    { id: "esports", url: "https://koa-hub.com/esports/", name: "KOA eSPORTS", logo: "sitio-esports-oscuro.png" },
    { id: "sports", url: "https://koa-hub.com/Xhock/", name: "KOA XHOCK", logo: "koa-logo-negro-transparente.png" },
    { id: "wellness", url: "https://koa-hub.com/wellness/", name: "KOA WELLNESS", logo: "koa-logo-negro-transparente.png" }
  ];

  var SOCIAL = [
    { key: "ig", name: "Instagram", url: "https://www.instagram.com/koa.esports_mx/", img: "instagram.png" },
    { key: "wa", name: "WhatsApp", url: "https://chat.whatsapp.com/CAX7kTUQhjNDlcl8fpBTUA", img: "whatsapp.png" },
    { key: "tt", name: "TikTok", url: "https://www.tiktok.com/@koa_esports", img: "tiktok.png" },
    { key: "dc", name: "Discord", url: "https://discord.gg/rsghdX4Vf", img: "discord.png" }
  ];

  var T = {
    es: {
      text: "Ecosistema que reúne deporte, gaming y bienestar en una misma comunidad. Transforma. Supera. Conecta.",
      follow: "Síguenos",
      sites: "Ecosistema KOA",
      here: "Estás aquí",
      hint: {
        hub: "Todo el ecosistema",
        esports: "Torneos, jugadores y comunidad",
        sports: "Torneo internacional de hockey en Cancún",
        wellness: "Experiencias y estados de transformación"
      },
      newTab: "(se abre en una pestaña nueva)",
      bottom: "Deporte · Gaming · Bienestar"
    },
    en: {
      text: "An ecosystem that brings sport, gaming and wellness together in one community. Transform. Surpass. Connect.",
      follow: "Follow us",
      sites: "KOA ecosystem",
      here: "You are here",
      hint: {
        hub: "The whole ecosystem",
        esports: "Tournaments, players and community",
        sports: "International hockey tournament in Cancún",
        wellness: "Experiences and states of transformation"
      },
      newTab: "(opens in a new tab)",
      bottom: "Sport · Gaming · Wellness"
    },
    ja: {
      text: "スポーツ、ゲーミング、ウェルネスをひとつのコミュニティにまとめるエコシステム。変革する。超える。つながる。",
      follow: "フォローする",
      sites: "KOAエコシステム",
      here: "現在のページ",
      hint: {
        hub: "エコシステム全体",
        esports: "大会・選手・コミュニティ",
        sports: "カンクンの国際ホッケー大会",
        wellness: "体験と変容のための場"
      },
      newTab: "(新しいタブで開きます)",
      bottom: "スポーツ · ゲーミング · ウェルネス"
    }
  };

  var current = host.getAttribute("data-current") || "";
  var legal = host.querySelector("[data-koa-legal]");
  if (legal) legal.parentNode.removeChild(legal);

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  /* Ancla "arriba" de la página actual: la primera que exista (#top, #inicio, #home). */
  function topAnchor() {
    var ids = ["top", "inicio", "home"];
    for (var i = 0; i < ids.length; i++) if (document.getElementById(ids[i])) return "#" + ids[i];
    return "#";
  }

  function language() {
    var l = (document.documentElement.lang || "es").slice(0, 2).toLowerCase();
    return T[l] ? l : "es";
  }

  function render() {
    var t = T[language()];

    var sites = SITES.map(function (s) {
      var here = s.id === current;
      var tile = s.id === "hub" ? "hub" : s.id;
      return (
        '<li><a class="koa-footer__site koa-footer__site--' + s.id + '" href="' + (here ? topAnchor() : s.url) + '"' +
        (here ? ' aria-current="page"' : "") + ' data-site="' + s.id + '">' +
        '<span class="koa-footer__tile koa-footer__tile--' + tile + '" aria-hidden="true"><img src="' + IMG + s.logo + '" alt="" width="28" height="12" loading="lazy"></span>' +
        '<span class="koa-footer__site-text"><span class="koa-footer__site-name">' + esc(s.name) + "</span>" +
        '<span class="koa-footer__site-hint">' + esc(here ? t.here : t.hint[s.id]) + "</span></span>" +
        '<span class="koa-footer__site-arrow" aria-hidden="true">' + (here ? "↑" : "↗") + "</span></a></li>"
      );
    }).join("");

    var social = SOCIAL.map(function (s) {
      return (
        '<li><a class="koa-footer__social-row" href="' + s.url + '" target="_blank" rel="noopener noreferrer" aria-label="' +
        esc(s.name + " KOA " + t.newTab) + '">' +
        '<span class="koa-footer__tile" aria-hidden="true"><img src="' + IMG + s.img + '" alt="" width="22" height="22" loading="lazy"></span>' +
        esc(s.name) + "</a></li>"
      );
    }).join("");

    host.innerHTML =
      '<div class="koa-footer__inner"><div class="koa-footer__grid" data-i18n-skip>' +
      '<div class="koa-footer__brand">' +
      '<a class="koa-footer__logo-link" href="https://koa-hub.com/" aria-label="KOA HUB">' +
      '<img src="' + IMG + 'koa-logo-blanco.png" alt="KOA" width="271" height="124"><span class="koa-footer__word">HUB</span></a>' +
      '<p class="koa-footer__text">' + esc(t.text) + "</p></div>" +
      '<div><h3 class="koa-footer__heading">' + esc(t.follow) + '</h3><ul class="koa-footer__social">' + social + "</ul></div>" +
      '<nav aria-label="' + esc(t.sites) + '"><h3 class="koa-footer__heading">' + esc(t.sites) + '</h3><ul class="koa-footer__sites">' + sites + "</ul></nav>" +
      '</div><div class="koa-footer__bottom">' +
      '<p data-i18n-skip>© <span data-koa-year>' + new Date().getFullYear() + "</span> KOA HUB</p>" +
      '<div class="koa-footer__legal-slot"></div>' +
      "<p data-i18n-skip>" + esc(t.bottom) + "</p>" +
      '<p class="koa-footer__credit" data-i18n-skip>Developed by <a href="https://hetor.dev">Hetor</a></p>' +
      "</div></div>";

    /* Aparición al scroll (la anima koa-scroll.js si el sitio lo carga). */
    host.querySelectorAll(".koa-footer__brand, .koa-footer__grid > div, .koa-footer__grid > nav").forEach(function (b, i) {
      b.setAttribute("data-koa-reveal", "");
      b.setAttribute("data-koa-delay", String(Math.min(i, 3) * 80));
    });
    host.querySelector(".koa-footer__bottom").setAttribute("data-koa-reveal", "fade");

    var slot = host.querySelector(".koa-footer__legal-slot");
    if (legal) {
      legal.classList.add("koa-footer__legal");
      slot.parentNode.replaceChild(legal, slot);
    } else if (slot) {
      slot.parentNode.removeChild(slot);
    }
    host.dispatchEvent(new CustomEvent("koa:footer-ready", { bubbles: true }));
  }

  render();
  host.setAttribute("data-koa-ready", "");

  /* Si el sitio cambia de idioma (HUB: ES/EN/JA), el pie lo sigue. */
  if ("MutationObserver" in window) {
    var last = language();
    new MutationObserver(function () {
      var now = language();
      if (now !== last) { last = now; render(); }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  }
})();
