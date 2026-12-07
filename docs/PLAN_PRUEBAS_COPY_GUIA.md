# Plan de pruebas — Copy de la guía de contenido (home)

Ejecución: `node tests/copy-guia.test.js` (incluida en `npm test`). Las pruebas previas (`fase1.test.js`, `esqueletos-fase1.test.js`, API y navegador) deben seguir pasando.

## Qué se agregó al home
Hero con el copy de la guía, "Respira. Ya llegaste.", ROH con 5 retornos y las 10 dimensiones, campaña "Súbele", magia moderna con longevidad, "Lo que vas a encontrar aquí", menú por trabajo (Experiencias, Comunidad, Tienda, Blog, Nosotros) y "Quédate un rato". Nearo Rounded solo en títulos (con Nunito de respaldo, la fuente no está en el repo).

## Casos
| ID | Verifica |
|----|----------|
| C1-C7 | Hero: etiqueta, titular, bajada, apoyo, botones, descriptor bajo el logo, título de pestaña |
| C8-C12 | Bienvenida, 5 retornos, 10 dimensiones con microcopy exacto, 4 frases "Súbele" |
| C13-C15 | Magia moderna, longevidad, "ponerle vida a tus años", 4 elementos "Lo que vas a encontrar" |
| C16-C22 | Menú de 5 secciones y anclas válidas; agenda dinámica intacta; acciones de cada sección; "Quédate un rato" |
| C23-C25 | Nearo Rounded en títulos y no en texto de párrafo |
| C26-C27 | Sin errores JS; sin scroll horizontal a 1440, 1024, 768, 390 y 360 px |

Cambios a pruebas previas: T4 cuenta solo las ofertas de `#crear`; T5 espera 5 retornos (la guía lista cinco).
Manual: revisar `tests/copy-desktop.png` y `tests/copy-mobile.png`.
