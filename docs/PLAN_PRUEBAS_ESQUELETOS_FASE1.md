# Plan de pruebas — Esqueletos de carga, Fase 1

Ejecución: `node tests/fase1.test.js` (previas, deben seguir pasando) y `node tests/esqueletos-fase1.test.js` (nuevas). Requiere `playwright`.

## Diseño
- Atributo `data-sk` marca cada bloque con esqueleto (`data-sk="text"` = barras por línea con máscara CSS; sin valor = losa con la forma del elemento: tarjetas, pills, botones, input, enlaces del pie).
- Solo con JS: un script inline en `<head>` añade `html.skel-on`, `aria-busy` en `body` y `aria-hidden` en los esqueletos. Sin JS el contenido nunca se oculta.
- El contenido sigue en el flujo (`visibility:hidden`), así que no hay layout shift al retirarlo.
- Se retiran cuando `load` y `document.fonts.ready` terminaron, o a los 3.5 s (timeout de seguridad).
- Shimmer con `background-position`; `prefers-reduced-motion` lo deja estático. Tonos de la paleta sage (variantes para secciones tint, bloque Únete y pie oscuro).
- El sitio no tiene `<img>` (los blobs del hero son decorativos CSS); un `<img data-sk>` futuro heredaría la losa.

## Casos
| ID | Verifica |
|----|----------|
| E1-E2 | `skel-on` y `aria-busy` mientras carga |
| E3-E5 | Cantidad y cobertura: hero, secciones, tarjetas, formulario, pie |
| E4, E10 | `aria-hidden` en esqueletos; se retiran junto con `aria-busy` |
| E6-E8 | Shimmer + máscara; contenido oculto; sin clics |
| E9, E14 | Retiro por timeout y por carga normal |
| E11, E17 | Sin layout shift (escritorio y móvil 375 px), sin scroll horizontal |
| E15 | Sin JS: contenido visible |
| E16 | Movimiento reducido: sin animación |
| E13 | Sin errores JS |

Manual: revisar `tests/skeleton-desktop.png` (generada por la prueba) y estrangular red en DevTools.
