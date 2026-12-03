# Plan de pruebas — Pagos, Fase 2

`npm test` corre primero las pruebas anteriores y luego estas. Stripe está simulado: antes de cobrar de verdad hay que probar en modo test.

| ID | Verifica |
|----|----------|
| P1-P2 | Se exige cuenta; precio del servidor; sin cobros duplicados al reintentar |
| P3 | Solo el webhook firmado confirma; idempotente; lista de inscritos solo admin |
| P4-P5 | OXXO, expirado, importe distinto, reembolso |
| P6-P8 | Cambio de precio, gratis, pasado/borrador, borrado protegido, sin secretos |
| Q1-Q5 | Flujo completo en navegador (`tests/browser-fase2.mjs`) |

## Manual en modo test de Stripe
1. Pagar con `4242 4242 4242 4242` y confirmar que el boleto aparece en "Mi cuenta".
2. Reembolsar en el panel de Stripe y confirmar que cambia a "Reembolsado".
