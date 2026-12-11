import { api, el, card, say, when } from './common.js';
import { ticketQR } from './qr.js';
import { mountGoogle } from './google.js';

const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const eventId = query.get('evento');
const STATUS = { paid: 'Boleto confirmado', processing: 'Pago en proceso', review: 'Pago en revisión', refunded: 'Reembolsado' };

async function loadTickets() {
  const { tickets } = await api('tickets');
  const cards = await Promise.all(tickets.map(async (t) => {
    const canvas = t.code && await ticketQR(t.code);
    let save = null;
    if (canvas) {
      save = el('button', { type: 'button', className: 'btn btn-sm btn-ghost', textContent: 'Descargar QR' });
      save.onclick = () => el('a', { href: canvas.toDataURL('image/png'), download: 'boleto-koa.png' }).click();
    }
    return el('article', { className: 'panel' },
      el('h3', { textContent: t.title }),
      el('p', { textContent: [STATUS[t.status], when(t.starts_at), t.location].filter(Boolean).join(' · ') }),
      t.access_info && el('p', { textContent: `Tu acceso: ${t.access_info}` }),
      canvas && el('p', { textContent: t.checked_in_at ? 'Este boleto ya registró su entrada.' : 'Muestra este QR en la entrada.' }),
      canvas, save);
  }));
  $('tickets').replaceChildren(...(cards.length ? cards : [el('p', { textContent: 'Aún no tienes boletos.' })]));
  return tickets;
}

function buyButton(post) {
  const button = el('button', { className: 'btn', textContent: post.price ? 'Pagar boleto' : 'Inscribirme gratis' });
  button.onclick = async () => {
    button.disabled = true;
    try {
      const result = await api('checkout', 'POST', { postId: post.id });
      if (result.url) { location.assign(result.url); return; }
      say($('msg'), '¡Listo! Ya estás inscrito.');
      await show();
    } catch (error) { say($('msg'), error.message, true); }
    button.disabled = false;
  };
  return button;
}
let isLogin = false;

function setMode(login) {
  isLogin = login;
  $('authTitle').textContent = login ? 'Inicia sesión' : 'Crea tu cuenta';
  $('authSubmit').textContent = login ? 'Entrar' : 'Crear cuenta';
  $('switch').textContent = login ? 'Quiero crear una cuenta' : 'Ya tengo cuenta';
  $('nameField').hidden = login;
}
$('switch').onclick = () => { setMode(!isLogin); say($('msg'), ''); };

async function show() {
  const { user } = await api('me');
  $('guest').hidden = !!user;
  $('member').hidden = $('logout').hidden = !user;
  if (!user) {
    if (eventId) say($('msg'), 'Primero crea tu cuenta o inicia sesión; después pagas tu boleto.');
    return;
  }
  $('hello').textContent = `Hola, ${user.name}`;
  $('adminLink').hidden = user.role !== 'admin';
  const { posts } = await api('posts');
  const tickets = await loadTickets();
  const post = posts.find((p) => p.id === eventId);
  const owned = tickets.some((t) => t.post_id === eventId && t.status !== 'refunded');
  $('selected').replaceChildren(post && !owned ? card(post, buyButton(post)) : el('p', {}, el('a', { href: './#agenda', textContent: 'Ver la agenda' })));
  if (query.get('pago') === 'ok') {
    say($('msg'), 'Gracias. Tu boleto aparece abajo en cuanto Stripe confirme el pago.');
    // El webhook puede tardar unos segundos.
    for (let i = 0; i < 4; i++) { await new Promise((ok) => setTimeout(ok, 3000)); await loadTickets(); }
  }
}

$('auth').onsubmit = async (e) => {
  e.preventDefault();
  $('authSubmit').disabled = true;
  try {
    await api(isLogin ? 'login' : 'register', 'POST', Object.fromEntries(new FormData(e.target)));
    e.target.reset(); say($('msg'), '');
    await show();
  } catch (error) { say($('msg'), error.message, true); }
  $('authSubmit').disabled = false;
};
mountGoogle($('googleBtn'), { onDone: () => { say($('msg'), ''); show(); }, onError: (m) => say($('msg'), m, true) })
  .then((on) => { $('googleBox').hidden = !on; });
$('logout').onclick = async () => { await api('logout', 'POST', {}); location.reload(); };
show().catch((error) => say($('msg'), error.message, true));
