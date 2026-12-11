# Plan de pruebas — Fase 6: legal y cookies configurables

Se ejecuta **junto con** los planes de las fases 1–5 (regresión): `npm test`.
Las pruebas de navegador de fases 1–5 arrancan con la elección de cookies ya hecha (`tests/preconsent.cjs`); la de Fase 6 NO, para probar el banner real.

| Suite | Comando | Cubre |
|---|---|---|
| API / archivos | `node --test tests/api-fase6.test.mjs` | L1 registro exige `accept === true` · L2 guarda fecha y versión · L3 Google (cuenta nueva exige aceptar, vincular no) · L4 versión de `legal.js` = `TERMS_VERSION` · L5 secciones mínimas y enlaces cruzados · L6 sin scripts/eventos en línea (CSP) y llaves `data-legal` válidas · L7 pie, casilla y aviso de Google, analytics ya no se carga directo · L8 aviso de datos pendientes |
| Navegador | `node tests/browser-fase6.mjs` | K1–K3 banner con 3 opciones · K4–K5 "Solo necesarias" persiste · K6–K9 configurar por categoría, Escape, analítica en la misma visita · K10–K11 aceptar todo y revocar (recarga sin analítica) · K12–K13 caducidad 12 meses y cambio de versión · K14–K16 Google no carga sin consentimiento · K17–K19 casilla de Términos y constancia · K20–K23 páginas legales · K24–K26 móvil y reduced-motion · K27 sin errores JS/CSP |

Criterio de aprobación: todo en verde, y las fases 1–5 siguen en verde.
