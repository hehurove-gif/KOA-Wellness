# Plan de pruebas — Panel, Fase 1 (cuentas y CRUD)

`npm test` (requiere Node 22+ y `playwright`). Incluye las pruebas anteriores del sitio.

| ID | Verifica |
|----|----------|
| A1-A3 | Registro, validaciones, login/logout, freno a fuerza bruta (`tests/api-fase1.test.mjs`) |
| A4-A6 | CRUD solo admin; borradores y acceso privado nunca públicos; validación |
| A7 | Origen ajeno rechazado; sin D1 la API da 503 y el sitio sigue |
| N1-N9 | Flujo en navegador: cuenta, panel, crear/editar/eliminar, agenda, móvil (`tests/browser-fase1.mjs`) |
