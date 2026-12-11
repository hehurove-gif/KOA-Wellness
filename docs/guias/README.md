# Guías de puesta en marcha — KOA Wellness

Una guía por aspecto. Hazlas en este orden (las 1 a 4 son obligatorias para abrir; el resto, según lo que quieras activar).

| # | Guía | Obligatoria | Tiempo |
|---|---|---|---|
| 1 | [Base de datos (D1) y migraciones](01-base-de-datos-d1.md) | Sí | 10 min |
| 2 | [Llave de sesiones (SESSION_SECRET) y JWT](02-llave-de-sesiones.md) | Sí | 5 min |
| 3 | [Pagos con Stripe](03-stripe.md) | Sí (para cobrar) | 20 min |
| 4 | [Datos legales y páginas de privacidad, términos y cookies](04-datos-legales.md) | Sí | 15 min + revisión legal |
| 5 | [Acceso con Google](05-google-login.md) | No | 15 min |
| 6 | [Correo con Resend (verificar y recuperar contraseña)](06-correo-resend.md) | Recomendada | 20 min |
| 7 | [Tiempo real: Workers de pago y Durable Objects](07-tiempo-real-workers-pago.md) | Recomendada | 10 min |
| 8 | [Anti-bots con Cloudflare Turnstile](08-turnstile-anti-bots.md) | Recomendada (aún sin implementar) | 30 min |
| 9 | [Respaldos, Dependabot y revisión de seguridad](09-respaldos-ci-seguridad.md) | Recomendada | 30 min |
| 10 | [Contenido, SEO y analítica](10-contenido-seo-analitica.md) | Sí (contenido real) | variable |

Lista final antes de publicar: [11-checklist-lanzamiento.md](11-checklist-lanzamiento.md).

Convención: los secretos **nunca** van en el repo; se guardan con `npx wrangler secret put NOMBRE` (producción) o en `.dev.vars` (local, ignorado por git).
