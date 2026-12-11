# Plan de pruebas — Fase 4: panel de conferencias y cuentas con Google

Ejecutar: `node --test tests/api-fase4.test.mjs` y `node tests/browser-fase4.mjs` (o todo con `npm test`).
Google se simula con llaves RSA propias y los certificados interceptados (`tests/google-mock.mjs`); no se llama a Google.

## API (tests/api-fase4.test.mjs)
| # | Qué se comprueba |
|---|------------------|
| G1 | Google crea la cuenta (cliente) con sesión en cookie; un segundo ingreso no duplica |
| G2 | `ADMIN_EMAILS` (sin importar mayúsculas ni separadores) da rol admin; los demás quedan como cliente |
| G3 | Una cuenta de correo existente se vincula, su contraseña se invalida y sus sesiones se cierran |
| G4 | Se rechazan: audiencia ajena, vencido, emisor falso, correo sin verificar, firma de otra llave, `alg:none`, llave desconocida, payload alterado, basura |
| G5 | Sin `GOOGLE_CLIENT_ID`: `/config` devuelve null y `/google` responde 503 |
| G6 | Cuenta solo-Google no entra con contraseña y su correo no se puede volver a registrar |
| G7 | Freno de intentos (429) y rechazo de Origin ajeno |
| G8 | Las llaves de Google se reutilizan (no se piden en cada ingreso) |
| C1 | Conferencia con ponente y modalidad: se guarda, se edita y sale en lo público sin `access_info` |
| C2 | Modalidad o ponente inválidos → 422; clientes y visitantes no pueden publicar |

## Navegador (tests/browser-fase4.mjs)
| # | Qué se comprueba |
|---|------------------|
| P1–P5 | Botón de Google en Mi cuenta (con y sin Client ID, y si Google no carga); crear cuenta, sesión al recargar |
| P6–P8 | Panel: sin sesión ofrece Google; una cuenta no admin no entra; un correo de `ADMIN_EMAILS` sí |
| P9–P10 | Tipo por defecto Conferencia; vista previa en vivo con ponente y modalidad |
| P11–P13 | Guardar crea borrador (no sale en la agenda); "Publicar" la muestra con ponente y modalidad |
| P14–P17 | Duplicar, filtros (Borradores / Conferencias), "Pasar a borrador" la retira |
| P18–P19 | Móvil sin scroll horizontal; sin errores JS |
