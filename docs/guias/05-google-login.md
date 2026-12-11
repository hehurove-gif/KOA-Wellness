# 5. Acceso con Google (opcional)

**Para qué:** botón "Continuar con Google" y administradores por correo verificado. Sin Client ID el botón no aparece.

## Pasos
1. console.cloud.google.com → proyecto nuevo → *APIs y servicios → Pantalla de consentimiento de OAuth*: tipo **Externo**, nombre "KOA Wellness", correo de soporte, enlace a `https://koa-hub.com/wellness/privacidad.html` y `.../terminos.html`. Publica la app (si queda en "Prueba", solo entran usuarios de prueba).
2. *Credenciales → Crear credenciales → ID de cliente de OAuth* → **Aplicación web**.
3. *Orígenes de JavaScript autorizados*: `https://koa-hub.com` (y tu URL `workers.dev` si la usas). No se necesita URI de redireccionamiento.
4. En `wrangler.jsonc` → `vars`: `GOOGLE_CLIENT_ID` (es público) y `ADMIN_EMAILS` (correos de administración separados por coma). Commit y push.
5. Prueba: en `cuenta.html` acepta cookies de terceros (o pulsa "Continuar con Google", que lo pide) y entra. Con un correo de `ADMIN_EMAILS` verás "Ir al panel".

## Ojo
- Si una cuenta de correo/contraseña ya existía con ese correo, al entrar con Google se **vincula y su contraseña se invalida** (protección contra quien registró un correo ajeno).
- Las cuentas nuevas por Google aceptan Términos y Aviso por el texto junto al botón; se guarda constancia.
- Google puede mostrar advertencia de "app no verificada" si pides permisos extra; aquí solo se usa identidad básica, no requiere verificación.
