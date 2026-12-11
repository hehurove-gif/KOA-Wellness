# 11. Checklist de lanzamiento

**Infraestructura**
- [ ] D1 creada, migraciones 0001–0006 aplicadas en remoto (guía 1)
- [ ] `SESSION_SECRET` creado (guía 2)
- [ ] Stripe: llaves + webhook en modo vivo, compra real de prueba reembolsada (guía 3)
- [ ] Workers Paid + deploy con `LiveHub` (guía 7)
- [ ] Rutas `koa-hub.com/wellness*` activas

**Legal**
- [ ] `public/legal.js` completo (sin "PENDIENTE" en las 3 páginas) (guía 4)
- [ ] Abogado revisó Privacidad, Términos y política de reembolsos
- [ ] Buzón de privacidad existe y alguien lo atiende (20 días hábiles)

**Cuentas y seguridad**
- [ ] Al menos 2 administradores (el sistema no deja borrar al último) (guía 1/5)
- [ ] Resend verificado y correos llegando (guía 6) · Google configurado si se usa (guía 5)
- [ ] Turnstile o reglas WAF de rate limiting (guía 8)
- [ ] Respaldo ensayado, Dependabot activo (guía 9)
- [ ] cabeceras A/A+ en securityheaders.com; sin errores CSP en la consola

**Contenido**
- [ ] Fotos y textos finales, og:image, sitemap (guía 10)
- [ ] Banner de cookies probado en ventana privada (analítica solo tras aceptar)

**Pruebas**
- [ ] `npm test` en verde (fases 1–6) y `node tests/e2e-live.mjs`
