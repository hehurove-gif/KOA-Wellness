// Compartido por agenda, cuenta y panel. Rutas relativas: funcionan en / y en /wellness/.
export async function api(path, method = 'GET', body) {
  const res = await fetch(`api/${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'No se pudo completar la acción.'), { status: res.status });
  return data;
}
// Crea elementos con textContent: nada de lo publicado se interpreta como HTML.
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
}
export const money = (cents) => (cents ? new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(cents / 100) : 'Gratis');
export const when = (s) => (s ? new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(`${s}:00Z`)) : '');
export const TYPE = { curso: 'Curso', platica: 'Plática', contenido: 'Contenido' };
export function say(node, text, isError = false) { node.textContent = text; node.classList.toggle('error', isError); }
export function card(p, ...extra) {
  return el('article', { className: 'card post' },
    p.image_url && el('img', { src: p.image_url, alt: '', loading: 'lazy' }),
    el('p', { className: 'eyebrow', textContent: TYPE[p.type] }),
    el('h3', { textContent: p.title }),
    (p.starts_at || p.location) && el('p', { textContent: [when(p.starts_at), p.location].filter(Boolean).join(' · ') }),
    el('p', { className: 'desc', textContent: p.description }),
    el('p', { className: 'price', textContent: money(p.price) }),
    ...extra);
}
