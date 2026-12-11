# 2. Llave de sesiones (SESSION_SECRET) y JWT

**Para qué:** firma los JWT de acceso (15 min). **Sin esta llave el sitio se niega a abrir sesiones (error 503)**: es a propósito (falla cerrado).

## Crear la llave (producción)
1. Genera 48 bytes aleatorios y guárdalos como secreto:
   `openssl rand -base64 48 | npx wrangler secret put SESSION_SECRET`
2. Requisito: mínimo 32 caracteres. No la pongas en el repo ni la compartas por chat.

## Desarrollo local
Crea `.dev.vars` (ya está en `.gitignore`):
```
SESSION_SECRET=una-llave-larga-de-al-menos-32-caracteres
```

## Rotarla (cada 6–12 meses o si se filtró)
1. `echo "LLAVE-ACTUAL" | npx wrangler secret put SESSION_SECRET_PREVIOUS`
2. `openssl rand -base64 48 | npx wrangler secret put SESSION_SECRET`
3. Pasados 15 minutos (vida del JWT) borra la vieja: `npx wrangler secret delete SESSION_SECRET_PREVIOUS`
Las sesiones largas (14 días) no se pierden: solo se emite otro JWT.

## Si se filtró de verdad
Rota (pasos 1–2) y, para cerrar **todas** las sesiones de inmediato: `npx wrangler d1 execute koa-wellness --remote --command "DELETE FROM sessions"`.

## Cómo funciona (resumen)
Cookie `koaw_session` (opaca, revocable, 14 días) + cookie `koaw_at` (JWT HS256, 15 min). Detalle: `docs/SEGURIDAD_OWASP.md`.
