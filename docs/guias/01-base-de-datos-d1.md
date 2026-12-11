# 1. Base de datos (D1) y migraciones

**Para qué:** guarda cuentas, publicaciones, boletos, sesiones y la bitácora de seguridad. Sin ella el panel responde "base de datos no conectada".

## Pasos
1. Crea la base: `npx wrangler d1 create koa-wellness`. Copia el `database_id` que imprime.
2. En `wrangler.jsonc` descomenta la línea `d1_databases` (quita solo las `//`) y pega el id.
3. Aplica las migraciones **en orden** (0001 a 0006; wrangler lleva el control de cuáles faltan):
   `npx wrangler d1 migrations apply koa-wellness --remote`
4. Verifica: `npx wrangler d1 execute koa-wellness --remote --command "SELECT name FROM sqlite_master WHERE type='table'"` debe listar `users`, `sessions`, `posts`, `registrations`, `account_tokens`, `audit_log` y `rate_limits`.
5. Haz commit y push (el deploy lo toma de ahí).

## Primera persona administradora
- Con Google: pon su correo en `ADMIN_EMAILS` (guía 5). 
- Con correo y contraseña: que cree su cuenta en `cuenta.html` y luego:
  `npx wrangler d1 execute koa-wellness --remote --command "UPDATE users SET role='admin' WHERE email='TU-CORREO'"`

## Si algo falla
- *"no such table"* → falta aplicar migraciones (paso 3).
- *"duplicate column"* al migrar → ya se aplicó parcialmente; revisa `d1_migrations` con `SELECT * FROM d1_migrations`.
- Local: `npm run dev` crea una base local aparte; aplica allí con `npx wrangler d1 migrations apply koa-wellness --local -c wrangler.dev.jsonc`.
