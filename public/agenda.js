import { api, el, card } from './common.js';
import { connectLive } from './live.js';

// Home: una experiencia destacada y las 3 siguientes fechas; el resto queda tras "Ver todas".
const box = document.getElementById('posts');
const more = document.getElementById('postsMore');
const toggle = document.getElementById('postsToggle');
const action = (p) => el('a', { className: 'btn btn-sm', href: `cuenta.html?evento=${p.id}`, textContent: p.price ? 'Comprar boleto' : 'Inscribirme' });

let wired = false;
async function render() {
  const { posts } = await api('posts');
  if (posts.length) {
    const nodes = posts.map((p) => card(p, action(p)));
    nodes[0].classList.add('featured');
    nodes[0].prepend(el('span', { className: 'badge', textContent: 'Próxima' }));
    box.replaceChildren(...nodes.slice(0, 4));
    window.KOAScroll?.scan(box);
    if (nodes.length > 4) {
      more.replaceChildren(...nodes.slice(4));
      toggle.hidden = false;
      if (!wired) { wired = true; toggle.addEventListener('click', () => {
        const open = more.hidden;
        more.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
        toggle.textContent = open ? 'Ver menos' : 'Ver todas las experiencias';
      }); }
    } else { more.replaceChildren(); toggle.hidden = true; more.hidden = true; }
  }
}
try {
  await render();
  const note = document.getElementById('liveNote');
  connectLive('public', (e) => { if (e.type === 'posts') render().then(() => { if (note) note.textContent = 'La agenda se actualizó.'; }).catch(() => {}); });
} catch { /* sin API (p. ej. base de datos aún no conectada): queda el mensaje inicial */ }
