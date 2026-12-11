# 6. Correo con Resend (verificar cuenta y recuperar contraseña)

**Para qué:** enviar el enlace de verificación (24 h) y de recuperar contraseña (30 min). Sin esto esas funciones se ocultan y el sitio funciona igual, pero **una persona que olvide su contraseña solo podría recuperarla si escribes tú a mano**.

## Pasos
1. Cuenta en resend.com → *Domains → Add domain* (`koa-hub.com` o un subdominio como `mail.koa-hub.com`, mejor para no mezclar con otros correos).
2. En el DNS de Cloudflare agrega los registros que Resend muestra (SPF, DKIM y opcional DMARC). Espera a que el dominio diga **Verified**.
3. Crea una API key (*Sending access*): `npx wrangler secret put RESEND_API_KEY`.
4. En `wrangler.jsonc` → `vars` agrega:
   ```
   "MAIL_FROM": "KOA Wellness <no-reply@koa-hub.com>",
   "SITE_URL": "https://koa-hub.com/wellness"
   ```
   (`SITE_URL` evita que el enlace de recuperación use un origen manipulable.) Commit y push.
5. Prueba: crea una cuenta, debe llegar el correo de verificación; usa "Olvidé mi contraseña" en el login.

## Buenas prácticas
- Publica un DMARC (`v=DMARC1; p=none; rua=mailto:tu@correo`) y pásalo a `quarantine` cuando veas que todo cuadra.
- Revisa spam en la primera semana; si cae ahí, usa un subdominio dedicado.
- El enlace de recuperación caduca a los 30 min y es de un solo uso; al usarlo se cierran todas las sesiones.
