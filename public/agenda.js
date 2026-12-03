import { api, el, card } from './common.js';

const box = document.getElementById('posts');
try {
  const { posts } = await api('posts');
  if (posts.length) {
    box.replaceChildren(...posts.map((p) => card(p,
      el('a', { className: 'btn btn-sm', href: `cuenta.html?evento=${p.id}`, textContent: p.price ? 'Comprar boleto' : 'Inscribirme' }))));
  }
} catch { /* sin API (p. ej. base de datos aún no conectada): queda el mensaje inicial */ }
