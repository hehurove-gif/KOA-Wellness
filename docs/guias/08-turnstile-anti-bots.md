# 8. Anti-bots con Cloudflare Turnstile (pendiente de implementar)

**Estado:** hoy hay límite de intentos por IP, pero un atacante con muchas IP puede crear cuentas masivamente. Turnstile (gratis, sin puzzles) lo frena. **Aún no está en el código**; esta guía deja todo listo y puedo implementarlo cuando quieras.

## Pasos de Cloudflare (tuyos)
1. Dashboard → *Turnstile → Add widget*: dominio `koa-hub.com`, modo **Managed**. Copia *Site key* (pública) y *Secret key*.
2. Guarda la secreta: `npx wrangler secret put TURNSTILE_SECRET`. La site key irá en `vars` (`TURNSTILE_SITE_KEY`).
3. Para pruebas usa las llaves oficiales de prueba (site `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA` = siempre pasa).

## Qué hay que implementar (código)
- **Front:** en el formulario de registro/login/recuperar, cargar `https://challenges.cloudflare.com/turnstile/v0/api.js` y enviar el token `cf-turnstile-response` con el POST. Debe cargarse tras consentimiento solo si lo consideras no esencial; como es de seguridad, se clasifica como "necesaria" y se declara en la política de cookies.
- **CSP** (`src/security.js`): permitir `script-src https://challenges.cloudflare.com`, `frame-src https://challenges.cloudflare.com` y `connect-src` si hace falta.
- **Servidor:** en `register`, `login` y `forgot`, validar el token con `POST https://challenges.cloudflare.com/turnstile/v0/siteverify` (`secret`, `response`, `remoteip`); rechazar con 400 si falla. Si `TURNSTILE_SECRET` no está definido, omitir (para dev/pruebas).
- **Pruebas:** token válido/ inválido / ausente, y que sin secreto no bloquee.
- Actualizar `cookies.html` y `privacidad.html` (Cloudflare Turnstile como proveedor).

## Alternativa mínima mientras tanto
Reglas WAF de Cloudflare (*Security → WAF → Rate limiting*): `POST /wellness/api/register` y `/login` máx. 10/min por IP.
