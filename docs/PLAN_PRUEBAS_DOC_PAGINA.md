# Plan de pruebas — cambios del doc "KOA Wellness página" + animaciones + footer

Ejecutar: `node tests/doc-pagina.test.mjs` (y luego los planes anteriores: `npm test`).

| # | Qué se comprueba |
|---|------------------|
| D1 | Menú en el orden del doc: Experiencias, Comunidad, Agentes Wellness, Tienda, Blog, Nosotros, Empresas (+ Mi cuenta, Únete); cada ancla existe |
| D2 | Las secciones aparecen en la página en el mismo orden que el menú |
| D3 | Agenda con datos: 1 destacada ("Próxima") + 3 siguientes visibles; el resto tras "Ver todas las experiencias" (alterna y actualiza aria-expanded) |
| D4 | Agenda sin datos: queda el mensaje "Muy pronto publicaremos nuevas experiencias." y no hay botón de "Ver todas" |
| D5 | Experiencias lista Branding Personal para agentes de la salud, NeuroJOY y Re:Live |
| D6 | Comunidad: 3 beneficios, "mensual o anual" y el botón "Vuélvete parte de KOA" |
| D7 | Agentes Wellness: solicitud y entrevista, solo con aprobación, pago único o suscripción |
| D8 | Empresas: 4 planes (a la medida, in-company, team building, retiros privados) y "Agendar un diagnóstico" |
| D9 | Tienda: 3 tarjetas (digitales, regalo, físicos); Blog: 3 tarjetas "Muy pronto" |
| D10 | Nosotros: "Por qué existimos" en 3 líneas (hawaiano / dos despertares / lo que enseñaron) |
| D11 | Footer = el compartido de KOA: marcado `data-current="wellness"`, 4 sitios con logo cargado, redes, crédito Hetor |
| D12 | Movimiento: hero con entrada escalonada; con `prefers-reduced-motion` no hay animaciones ni se oculta nada |
| D13 | Sin JavaScript todo el contenido es visible (nada queda en opacity 0) |
| D14 | Estilos: sin `transition: all` ni `ease-in`; el hover con transform solo bajo `(hover:hover) and (pointer:fine)` |
| D15 | Menú en una sola fila a 1280 px; con botón hamburguesa a ≤1180 px; sin scroll horizontal en 1440/1280/1024/768/390 |
| D16 | Sin errores de JavaScript |
