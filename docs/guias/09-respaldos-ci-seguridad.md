# 9. Respaldos, Dependabot y revisión de seguridad

## A. Respaldos de la base (D1)
- **Time Travel (incluido):** restaura a cualquier minuto de los últimos 30 días.
  - Ver estado: `npx wrangler d1 time-travel info koa-wellness`
  - Restaurar: `npx wrangler d1 time-travel restore koa-wellness --timestamp=2026-12-11T10:00:00Z` (guarda el "bookmark" anterior que imprime por si te arrepientes).
- **Exportación manual** (antes de cambios grandes): `npx wrangler d1 export koa-wellness --remote --output=respaldo.sql`. Guarda el archivo **fuera del repo** (contiene datos personales) y cifrado.
- Ensaya una restauración en una base de prueba al menos una vez.

## B. Dependabot y auditoría de dependencias
Crea `.github/dependabot.yml`:
```yaml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule: { interval: weekly }
    open-pull-requests-limit: 5
```
Activa también en GitHub: *Settings → Code security → Dependabot alerts* y *Secret scanning (push protection)*.
Mensual: `npm audit` y `npm outdated`.

## C. Integración continua (opcional)
`.github/workflows/test.yml`: en cada push corre `npm ci`, `npx playwright install chromium` y `npm test`. Así ningún cambio llega a `main` sin pasar las 5 fases de pruebas.

## D. Revisión de seguridad independiente
Antes de abrir al público, pide a alguien ajeno al desarrollo: (1) revisar `docs/SEGURIDAD_OWASP.md`, (2) un pentest ligero de login, recuperación, pagos/webhook y canal admin, (3) comprobar las cabeceras en securityheaders.com. Corrige hallazgos y repite `npm test`.

## E. Monitoreo
`observability` ya está activada en `wrangler.jsonc`: en el dashboard (Workers → koa-wellness → Observability) filtra por `sec:true` para ver eventos de seguridad. Crea una alerta si suben `login_fail`, `rate_limited` o `webhook_bad_signature`.
