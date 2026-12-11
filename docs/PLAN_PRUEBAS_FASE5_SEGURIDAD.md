# Plan de pruebas — Fase 5: cuentas, OWASP, JWT y WebSockets

Se ejecuta **junto con** los planes de las fases 1–4 (regresión): `npm test` corre todo.

| Suite | Comando | Cubre |
|---|---|---|
| API | `node --test tests/api-fase5.test.mjs` | J1–J8 JWT/sesiones · P1–P9 contraseñas, recuperar, verificar, sesiones, baja, perfil · A1–A2 bitácora · S1–S5 cabeceras, CSRF, errores, tamaño, inyección/IDOR · L1–L5 canales en vivo y `LiveHub` |
| Navegador (cuentas) | `node tests/browser-fase5.mjs` | Q1–Q14 formulario 10+ caracteres, panel de seguridad, sesiones, reset por enlace, baja de cuenta, **sin violaciones de CSP** |
| E2E real | `node tests/e2e-live.mjs` | W0–W11 con `wrangler dev` (workerd + Durable Object + D1 local): agenda pública y asistencia actualizadas por WebSocket, canal admin protegido, origen ajeno rechazado |

Criterio: todas pasan; si falla alguna, se corrige y se repite el plan completo (fases 1–5).
Nota: `e2e-live` necesita el binario `workerd` (viene con `npm install`) y crea/borra un `.dev.vars` temporal.
