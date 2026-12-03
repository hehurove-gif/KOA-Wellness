# KOA Wellness

Sitio estático (`public/`) en un Cloudflare Worker. `worker.js` permite servirlo en `koa-hub.com/wellness/`.

## Conectar koa-hub.com/wellness

1. En la cuenta de Cloudflare donde está la zona `koa-hub.com`: *Workers & Pages → Create → Import a repository* → este repo, con el nombre `koa-wellness` (Deploy command: `npx wrangler deploy`).
2. Comprueba el sitio en su URL `workers.dev`.
3. En `wrangler.jsonc`, descomenta `routes` (y agrega la coma indicada). Haz commit y push.
4. Abre `https://koa-hub.com/wellness/`.

La ruta tiene prioridad sobre el Custom Domain de `koa-home`; no hace falta cambiar ese repo. Las rutas distinguen mayúsculas: si se necesita otra variante (p. ej. `/WELLNESS`), agrégala a `routes`.

## Panel, cuentas y boletos

Flujo: la persona ve la agenda → crea su cuenta → paga cada evento con Stripe. El boleto solo se confirma con el webhook firmado.
Admin: `admin.html` (publicaciones: crear, editar, eliminar, ver inscritos).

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

### Boletos QR y acceso
Cada boleto pagado muestra un QR con el logo KOA en "Mi cuenta". En `asistencia.html` (admin) se elige el evento, se ve la lista de nombres, se escanea con la cámara (requiere HTTPS) o se marca a mano, y se descarga en CSV.
Si la base ya existía, vuelve a correr las migraciones (paso 2).

### Desarrollo
`npx wrangler d1 migrations apply koa-wellness --local -c wrangler.dev.jsonc` y `npm run dev`. Pruebas: `npm test`.

### Pendiente
Recuperar contraseña y verificar correo (requieren un proveedor de correo), cupo máximo por evento y aviso de privacidad.
