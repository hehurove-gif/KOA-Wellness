# 7. Tiempo real: Workers de pago y Durable Objects

**Para qué:** WebSockets. La agenda se actualiza sola al publicar y el panel de asistencia ve entradas e inscripciones al instante. Usa un Durable Object (`LiveHub`).

## Requisitos
- Plan **Workers Paid** (≈ US$5/mes). También cubre el mayor CPU que usa cifrar contraseñas (el plan gratuito da 10 ms por petición).
- `wrangler.jsonc` ya trae el binding `LIVE` y la migración `v1` (`new_sqlite_classes: ["LiveHub"]`).

## Pasos
1. Dashboard de Cloudflare → *Workers & Pages → Plans* → activa Workers Paid.
2. Haz deploy (push a `main`). La primera vez crea la clase `LiveHub` por la migración.
3. Prueba: abre la home en una ventana y el panel en otra; publica o edita una conferencia: la agenda cambia sola y aparece un aviso accesible.
4. Prueba de asistencia: abre `asistencia.html?evento=ID`, y marca una entrada desde otro dispositivo: aparece sin recargar.

## Si no quieres/puedes pagar
Quita `durable_objects` y `migrations` de `wrangler.jsonc`: todo funciona, solo sin tiempo real (la ruta `/api/live` responde 501 y las pantallas se actualizan al recargar).

## Seguridad (ya implementada)
El canal `public` solo avisa "algo cambió" (sin datos). El canal `admin` exige sesión de admin verificada en D1, origen igual al del sitio y se renueva cada 10 min. Máximo 400/20 conexiones.

## Verificación automática
`node tests/e2e-live.mjs` levanta `wrangler dev` y prueba todo con un WebSocket real.
