# 10. Contenido, SEO y analítica

## Contenido real
- Reemplaza textos provisionales por los finales (guía de contenido) y agrega **fotos reales** (peso < 300 KB, formato WebP/JPG) en `public/`.
- Tipografía Nearo Rounded: solo para títulos (licencia: confirma que cubre uso web).
- **Tienda, Blog y Agentes Wellness** hoy son secciones informativas. Para hacerlas funcionales hay que decidir alcance (carrito, publicación de artículos desde el panel, chat con agentes): dímelo y se planea por fases.

## SEO y compartir
1. Imagen para redes: 1200×630 en `public/og.jpg` y en `<head>`: `og:title`, `og:description`, `og:image`, `og:url`, `twitter:card`.
2. `public/sitemap.xml` con `https://koa-hub.com/wellness/` (las páginas legales sí; `cuenta`, `admin`, `asistencia` llevan `noindex`) y `robots.txt` apuntando al sitemap.
3. Da de alta la propiedad en Google Search Console y envía el sitemap.
4. Revisa con PageSpeed Insights (móvil) y corrige imágenes pesadas.

## Analítica
`/js/analytics.js` pertenece al sitio principal KOA (koa-hub.com). En Wellness **solo se carga si la persona acepta cookies de analítica** (`consent.js`). Confirma con quien administra ese script: qué datos recolecta, dónde se almacenan y si usa cookies; si cambia, actualiza `cookies.html` y `privacidad.html` (y sube la versión legal).
Compruébalo en producción: abre la home en una ventana privada → *Solo necesarias* → pestaña Network no debe pedir `analytics.js`; *Aceptar todas* → sí.
