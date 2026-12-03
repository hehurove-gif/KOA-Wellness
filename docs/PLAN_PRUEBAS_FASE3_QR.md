# Plan de pruebas — QR y asistencia, Fase 3

`npm test` corre las fases anteriores y luego estas.

| ID | Verifica |
|----|----------|
| R1-R3 | Solo admin; entrada única; otro evento, código falso o sin pago no pasan |
| S1-S6 | QR legible con logo, lista por evento, lectura con cámara simulada, CSV, móvil |

Manual: probar la cámara en un teléfono real (iPhone y Android) sobre HTTPS.
