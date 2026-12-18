# KOA Wellness

Sitio estático (`public/`) en un Cloudflare Worker. `worker.js` permite servirlo en `koa-hub.com/wellness/`.

## Conectar koa-hub.com/wellness

1. En la cuenta de Cloudflare donde está la zona `koa-hub.com`: *Workers & Pages → Create → Import a repository* → este repo, con el nombre `koa-wellness` (Deploy command: `npx wrangler deploy`).
2. Comprueba el sitio en su URL `workers.dev`.
3. En `wrangler.jsonc`, descomenta `routes` (y agrega la coma indicada). Haz commit y push.
4. Abre `https://koa-hub.com/wellness/`.

La ruta `/wellness/` tiene prioridad sobre el Custom Domain de `koa-home`; no hace falta cambiar ese repositorio. Las rutas distinguen mayúsculas: si se necesita otra variante (p. ej. `/WELLNESS`), agrégala a `routes`.

## Panel, cuentas y boletos

Flujo: la persona ve la agenda → crea su cuenta → paga cada evento con Stripe. El boleto solo se confirma con el webhook firmado.
Admin: `admin.html` (publicar conferencias, cursos y contenido: crear, editar, duplicar, publicar o pasar a borrador, vista previa, ver inscritos).

**Conferencias:** en el panel el tipo por defecto es *Conferencia* (ponente, modalidad presencial / en línea / híbrida, fecha, lugar, precio, imagen y acceso privado solo para quien tiene boleto). Guardar sin marcar "Publicado" deja un borrador; "Publicar" la muestra en la agenda del sitio.

### Activar en producción (una sola vez)
Requiere el plan **Workers Paid**: cifrar contraseñas usa más CPU que los 10 ms por petición del plan gratuito.

1. `npx wrangler d1 create koa-wellness`; pega el `database_id` en `wrangler.jsonc` y descomenta esa línea (quita solo las `//`).
2. `npx wrangler d1 migrations apply koa-wellness --remote`
3. En Stripe (modo test primero) → Developers → Webhooks, URL `https://koa-hub.com/wellness/api/stripe-webhook`, eventos:
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`.
4. `npx wrangler secret put STRIPE_SECRET_KEY` y `npx wrangler secret put STRIPE_WEBHOOK_SECRET`. Nunca van en el repo.
5. Commit y push.
6. Crea tu cuenta en `cuenta.html` y hazla admin:
   `npx wrangler d1 execute koa-wellness --remote --command "UPDATE users SET role='admin' WHERE email='TU-CORREO'"`

### Cuentas con Google (opcional)
El botón "Continuar con Google" aparece en Mi cuenta y en el panel solo si el sitio tiene un Client ID. Sin él, todo funciona con correo y contraseña.
1. Google Cloud Console → *APIs y servicios → Credenciales → Crear credenciales → ID de cliente de OAuth*, tipo **Aplicación web**.
2. *Orígenes de JavaScript autorizados*: `https://koa-hub.com` (y la URL `workers.dev` si la usas). No hace falta URI de redireccionamiento.
3. En `wrangler.jsonc` → `vars`: pega el Client ID en `GOOGLE_CLIENT_ID` (es público) y en `ADMIN_EMAILS` los correos que serán administradores, separados por comas. Commit y push.
4. La persona que entra con un correo de `ADMIN_EMAILS` queda como administradora (correo verificado por Google); ya no hace falta el `UPDATE users SET role='admin'`.
5. Si ya existía una cuenta con ese correo y contraseña, se vincula con Google, **su contraseña se invalida** y se cierran sus sesiones (así nadie que haya registrado el correo ajeno conserva acceso).
Aplica la migración nueva (`0004_conferencias_google.sql`) con el paso 2 de arriba.

### Boletos QR y acceso
Cada boleto pagado muestra un QR con el logo KOA en "Mi cuenta". En `asistencia.html` (admin) se elige el evento, se ve la lista de nombres, se escanea con la cámara (requiere HTTPS) o se marca a mano, y se descarga en CSV.
Si la base ya existía, vuelve a correr las migraciones (paso 2).

### Desarrollo
`npx wrangler d1 migrations apply koa-wellness --local -c wrangler.dev.jsonc` y `npm run dev`. Pruebas: `npm test`.

### Pendiente
Recuperar contraseña y verificar correo (requieren un proveedor de correo), cupo máximo por evento y aviso de privacidad.


## Seguridad, sesiones (JWT) y tiempo real (WebSockets)
Detalle y mapa OWASP Top 10:2025 en [`docs/SEGURIDAD_OWASP.md`](docs/SEGURIDAD_OWASP.md).

Pasos manuales antes de desplegar:
1. Aplica las migraciones nuevas: `npx wrangler d1 migrations apply koa-wellness --remote` (incluye `0004` y `0005`).
2. **Obligatorio** — llave de sesiones (≥32 caracteres aleatorios, sin ella el sitio no abre sesiones):
   `openssl rand -base64 48 | npx wrangler secret put SESSION_SECRET`.
   Rotación: pon la llave vieja en `SESSION_SECRET_PREVIOUS`, la nueva en `SESSION_SECRET`, y retira la vieja a los 15 min.
3. Opcional — correo (verificar cuenta y recuperar contraseña) con [Resend](https://resend.com): `npx wrangler secret put RESEND_API_KEY` y en `vars` `MAIL_FROM` (`"KOA <no-reply@koa-hub.com>"`) y `SITE_URL` (`https://koa-hub.com/wellness`). Sin esto esas funciones se ocultan.
4. Tiempo real: el Durable Object `LiveHub` ya está en `wrangler.jsonc` (migración `v1`); requiere plan Workers de pago. Sin él todo sigue funcionando, solo sin actualizaciones en vivo.
5. Desarrollo local: crea `.dev.vars` (ignorado por git) con `SESSION_SECRET=una-llave-larga-de-32-o-mas-caracteres` y corre `npm run dev`.

Canales en vivo: `public` (agenda se refresca sola cuando se publica/edita) y `admin` (check-in e inscripciones en tiempo real; exige sesión admin y se revalida cada 10 min).


## Legal y cookies
Páginas: `privacidad.html`, `terminos.html`, `cookies.html`; banner configurable en `consent.js` (analítica y Google solo con consentimiento). **Completa `public/legal.js`** (razón social, domicilio, correo de privacidad, jurisdicción) y haz revisar los textos con un abogado antes de publicar. Guías de puesta en marcha por tema: [`docs/guias/`](docs/guias/README.md). Aplica también la migración `0006_legal.sql`.
