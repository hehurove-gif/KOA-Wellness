# Seguridad — OWASP Top 10:2025, sesiones con JWT y tiempo real

Estado de cada categoría (evidencia = prueba automática en `tests/api-fase5.test.mjs`, `tests/browser-fase5.mjs`, `tests/e2e-live.mjs`).

| # | Categoría | Qué se hizo | Evidencia |
|---|---|---|---|
| A01 | Control de acceso roto | Cada ruta declara su nivel (`none`/`optional`/`session`/`user`/`admin`). Rutas de escritura y panel leen **rol y sesión en D1** (no confían en el JWT). Consultas siempre con `user_id` del servidor (sin IDOR). CSRF: Origin/`Sec-Fetch-Site` + cookies `SameSite=Lax`. WebSocket: Origin igual al del sitio (anti-CSWSH); canal `admin` solo para admin estricto. | J3, J5, S2, S5, L1, L2, W7–W11 |
| A02 | Configuración de seguridad incorrecta | Cabeceras en todas las respuestas: CSP (sin `unsafe-eval` ni script inline), `X-Frame-Options`, `nosniff`, Referrer-Policy, Permissions-Policy, COOP/CORP, HSTS en https. Errores genéricos sin pila. Secretos solo con `wrangler secret`/`.dev.vars` (ignorado por git). | S1, S3, W0, W4 |
| A03 | Fallas en la cadena de suministro | Solo `jsQR` (vendor, local) y Google Identity (CSP lo limita a ese dominio). `package-lock.json` versionado; `wrangler` solo en devDependencies. Recomendado: activar Dependabot y `npm audit` en CI. | revisión manual |
| A04 | Fallas criptográficas | Contraseñas PBKDF2-SHA256 con sal aleatoria; tokens (sesión, verificar, reset) de 256 bits, **solo se guarda su SHA-256**; JWT HS256 con llave ≥32 caracteres y rotación (`SESSION_SECRET_PREVIOUS`); comparación en tiempo constante; cookies `HttpOnly; Secure`. | J1, J2, J8, P4 |
| A05 | Inyección | Todas las consultas D1 parametrizadas; la UI crea nodos con `textContent` (sin `innerHTML` con datos); CSV neutraliza fórmulas; CSP como segunda barrera. | S5 |
| A06 | Diseño inseguro | Límites de intentos (login, registro, recuperar, verificar); tokens de un solo uso con vencimiento; baja de cuenta con confirmación; no se puede borrar al último admin; política de contraseña (10–128, lista de comunes, sin correo/nombre, HIBP opcional). | P1–P8 |
| A07 | Fallas de autenticación | Sesión opaca revocable (14 días) + JWT de acceso de 15 min; cambio/restablecer contraseña cierra las demás sesiones; "cerrar en todos lados"; Google con verificación RS256 del ID token; respuesta idéntica en recuperar contraseña (sin enumeración). | J4, P3–P7 |
| A08 | Fallas de integridad de software/datos | JWT con cabecera fija `{"alg":"HS256"}` (rechaza `none`/cambio de algoritmo); firma del webhook de Stripe verificada; nada se deserializa sin validar; mensajes del WebSocket entrantes se ignoran/limitan. | J2, L5 |
| A09 | Fallas de registro y alertas | Tabla `audit_log` (90 días) + `console.warn` para eventos sospechosos (visible con `observability`): login ok/fallido, límites, CSRF, acceso denegado, WS denegado, cambios de clave, altas/bajas, publicaciones, check-in, firma de webhook inválida. Panel admin → "Actividad reciente". Nunca se registran contraseñas ni tokens. | A1, A2 |
| A10 | Manejo incorrecto de condiciones excepcionales | `try/catch` global → 500 genérico; si falla D1 o falta `SESSION_SECRET` **se cierra** (no se abre acceso); fallo de HIBP o del Durable Object no bloquea la acción principal. | J7, L4, S3, S4 |

## Sesiones: JWT + sesión opaca (decisión)
OWASP prefiere sesiones del lado del servidor porque se revocan al instante; un JWT puro no. Por eso:
- **Cookie `koaw_session`** (opaca, 14 días, solo su hash en D1) = la sesión real, revocable.
- **Cookie `koaw_at`** = JWT HS256 de **15 min** (`iss koa-wellness`, `aud koaw`). Las rutas de solo lectura (`/api/me`, `/api/tickets`) lo aceptan sin tocar la base; las que modifican datos, el panel y el canal admin **consultan D1** y renuevan el JWT si el rol/nombre cambió.

## Riesgos aceptados / límites
- **PBKDF2 a 100 000 iteraciones**: tope de Workers; OWASP sugiere 600 000 (SHA-256). Mitigado con política de contraseñas, límites y HIBP. Alternativa futura: Argon2 vía WASM o un servicio de identidad.
- **Registro revela si un correo existe** (409): se mantiene por usabilidad; limitado por IP.
- **JWT**: tras revocar una sesión, `/api/me` y `/api/tickets` pueden seguir respondiendo hasta 15 min (solo lectura). Las páginas de cuenta/admin usan rutas estrictas.
- **`style-src 'unsafe-inline'`** por estilos en atributos; scripts sí están restringidos a `'self'` + Google.
- **Cookie sin prefijo `__Host-`**: la ruta es `/wellness`, no `/`.
- **Enlace de recuperación** usa el origen de la petición salvo que se defina `SITE_URL`.
- **Durable Objects** requieren plan Workers de pago; sin ellos el sitio funciona sin tiempo real.

Fuente de la lista: OWASP Top 10:2025 (https://owasp.org/Top10/2025/).
