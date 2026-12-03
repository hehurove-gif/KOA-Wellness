import { api, el, card, say } from './common.js';

const $ = (id) => document.getElementById(id);
const eventId = new URLSearchParams(location.search).get('evento');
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
  const post = posts.find((p) => p.id === eventId);
  $('selected').replaceChildren(...(post ? [card(post)] : [el('p', {}, el('a', { href: './#agenda', textContent: 'Ver la agenda' }))]));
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
$('logout').onclick = async () => { await api('logout', 'POST', {}); location.reload(); };
show().catch((error) => say($('msg'), error.message, true));
