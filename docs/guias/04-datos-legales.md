# 4. Datos legales: Aviso de privacidad, Términos y Cookies

**Para qué:** el sitio recaba datos personales y cobra; en México aplica la LFPDPPP (aviso de privacidad) y la Ley Federal de Protección al Consumidor. Las páginas ya están: `privacidad.html`, `terminos.html`, `cookies.html`, con banner de cookies configurable.

> Los textos son una base sólida pero **no sustituyen la revisión de un abogado** (sobre todo reembolsos, jurisdicción y transferencias). Pídele que los revise antes de abrir.

## Completa los datos del responsable (un solo archivo)
Edita `public/legal.js`:
```js
razonSocial: 'KOA ... S.A. de C.V.',   // quien opera el sitio
domicilio: 'Calle, número, colonia, CP, ciudad, estado',
correoPrivacidad: 'privacidad@koa-hub.com', // buzón real que alguien lea (derechos ARCO: 20 días hábiles)
jurisdiccion: 'Ciudad de México',
```
Mientras estén vacíos, las páginas muestran **[PENDIENTE: …]** resaltado en amarillo, y `npm test` imprime un aviso.

## Revisa estos puntos con tu abogado
1. Política de reembolsos (`terminos.html` §5): hoy dice "100 % si cancelamos; si cancela la persona, según cada evento".
2. Si algún día envías promociones o usas otra analítica/publicidad: actualiza finalidades secundarias y cookies.
3. Si se agregan proveedores nuevos (pagos, correo, CRM): agrégalos en la tabla de transferencias.

## Cuando cambies el texto
1. Edita las páginas y sube `version` y `fecha` en `public/legal.js` **y** `TERMS_VERSION` en `src/legal.js` (deben coincidir; hay una prueba).
2. Las cuentas nuevas guardan la versión aceptada. (Pendiente de producto: pedir re-aceptación a cuentas existentes si el cambio es sustancial.)

## Qué hace el sitio por sí solo
- Registro: casilla obligatoria; el servidor guarda fecha y versión aceptadas. Google: aviso visible y mismo registro en cuentas nuevas.
- Cookies: banner con *Solo necesarias / Configurar / Aceptar todas*; la analítica y los servicios de Google **no se cargan** sin consentimiento; se puede cambiar desde el pie ("Preferencias de cookies"); caduca a los 12 meses.
- Derechos ARCO: "Mi cuenta" permite editar, cambiar contraseña, cerrar sesiones y eliminar la cuenta; el resto por correo.
