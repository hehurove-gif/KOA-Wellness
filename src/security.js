// Cabeceras de seguridad para TODAS las respuestas (páginas, archivos y API): OWASP A02.
export function securityHeaders(request, response) {
  if (response.status === 101) return response; // una respuesta WebSocket no se puede reconstruir
  const url = new URL(request.url);
  const https = url.protocol === 'https:';
  const csp = [
    "default-src 'self'",
    "script-src 'self' https://accounts.google.com/gsi/client",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style", // 'unsafe-inline': atributos style de los componentes compartidos
    'font-src https://fonts.gstatic.com',
    "img-src 'self' https: data: blob:", // las imágenes de las publicaciones son enlaces https
    `connect-src 'self' ${https ? 'wss' : 'ws'}://${url.host} https://accounts.google.com/gsi/`,
    'frame-src https://accounts.google.com/gsi/',
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
  const h = new Headers(response.headers);
  h.set('Content-Security-Policy', csp);
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()'); // la cámara se usa para escanear boletos
  h.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups'); // el inicio de sesión de Google usa una ventana emergente
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  if (https) h.set('Strict-Transport-Security', 'max-age=31536000'); // sin includeSubDomains: koa-hub.com aloja otros sitios
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: h });
}
