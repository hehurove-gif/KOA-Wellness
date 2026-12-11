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
let cfg = {};
try { cfg = await api('config'); } catch { /* sin config: formulario básico */ }

function setMode(login) {
  isLogin = login;
  $('authTitle').textContent = login ? 'Inicia sesión' : 'Crea tu cuenta';
  $('authSubmit').textContent = login ? 'Entrar' : 'Crear cuenta';
  $('switch').textContent = login ? 'Quiero crear una cuenta' : 'Ya tengo cuenta';
  $('nameField').hidden = login;
  $('acceptField').hidden = login;
  $('acceptField').querySelector('input').required = !login;
  $('forgotLink').hidden = !(login && cfg.mail);
}
$('switch').onclick = () => { setMode(!isLogin); say($('msg'), ''); };

async function show() {
  // /account valida la sesión en la base de datos: una sesión revocada (cambio de clave, "cerrar en todos lados") se nota al instante.
  const { user } = await api('account').catch(() => ({ user: null }));
  $('guest').hidden = !!user;
  $('member').hidden = $('logout').hidden = !user;
  if (!user) {
    if (eventId) say($('msg'), 'Primero crea tu cuenta o inicia sesión; después pagas tu boleto.');
    return;
  }
  $('hello').textContent = `Hola, ${user.name}`;
  loadSecurity().catch(() => {});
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
    const data = Object.fromEntries(new FormData(e.target));
    data.accept = !!data.accept; // casilla de Términos y Aviso: el servidor guarda fecha y versión aceptadas
    await api(isLogin ? 'login' : 'register', 'POST', data);
    e.target.reset(); say($('msg'), '');
    await show();
  } catch (error) { say($('msg'), error.message, true); }
  $('authSubmit').disabled = false;
};
mountGoogle($('googleBtn'), { onDone: () => { say($('msg'), ''); show(); }, onError: (m) => say($('msg'), m, true) })
  .then((on) => { $('googleBox').hidden = !on; });
$('logout').onclick = async () => { await api('logout', 'POST', {}); location.reload(); };
show().catch((error) => say($('msg'), error.message, true));

// ---- Seguridad de la cuenta ----
const fail = (error) => say($('msg'), error.message, true);
const post = (path, body, ok) => api(path, 'POST', body).then((r) => { if (ok) say($('msg'), ok); return r; }).catch((e) => { fail(e); throw e; });

async function loadSecurity() {
  const { user, hasPassword, sessions } = await api('account');
  $('adminLink').hidden = user.role !== 'admin'; // rol leído de la base de datos
  $('verified').textContent = user.verified ? 'Correo verificado ✓' : 'Tu correo aún no está verificado.';
  if (!user.verified && cfg.mail) {
    const b = el('button', { type: 'button', className: 'btn btn-sm btn-ghost', textContent: 'Reenviar verificación' });
    b.onclick = () => post('verify/send', {}, 'Te enviamos un correo de verificación.').catch(() => {});
    $('verified').append(' ', b);
  }
  $('profile').elements.name.value = user.name;
  $('curField').hidden = $('delPw').hidden = !hasPassword;
  $('pwForm').elements.current.required = $('delForm').elements.password.required = hasPassword;
  $('sessions').replaceChildren(...sessions.map((x) => {
    const li = el('li', { textContent: `${x.current ? 'Esta sesión · ' : ''}${(x.ua || 'Dispositivo').slice(0, 60)} · desde ${new Date(x.created_at).toLocaleDateString('es-MX')}` });
    if (!x.current) {
      const b = el('button', { type: 'button', className: 'btn btn-sm btn-ghost', textContent: 'Cerrar' });
      b.onclick = async () => { await post('account/revoke-session', { id: x.id }, 'Sesión cerrada.').catch(() => {}); loadSecurity(); };
      li.append(' ', b);
    }
    return li;
  }));
}
$('profile').onsubmit = async (e) => { e.preventDefault(); try { await post('account/profile', { name: e.target.elements.name.value }, 'Nombre actualizado.'); await show(); } catch { /* ya mostrado */ } };
$('pwForm').onsubmit = async (e) => {
  e.preventDefault();
  try { await post('password/change', Object.fromEntries(new FormData(e.target)), 'Contraseña actualizada. Cerramos tus otras sesiones.'); e.target.reset(); await loadSecurity(); } catch { /* ya mostrado */ }
};
$('logoutAll').onclick = async () => { try { await post('account/logout-all', {}); location.reload(); } catch { /* ya mostrado */ } };
$('delForm').onsubmit = async (e) => {
  e.preventDefault();
  if (!confirm('¿Eliminar tu cuenta definitivamente?')) return;
  try { await post('account/delete', Object.fromEntries(new FormData(e.target))); location.reload(); } catch { /* ya mostrado */ }
};

// ---- Recuperar contraseña ----
$('forgotLink').onclick = () => { $('auth').hidden = true; $('forgot').hidden = false; };
$('forgotBack').onclick = () => { $('forgot').hidden = true; $('auth').hidden = false; };
$('forgot').onsubmit = async (e) => {
  e.preventDefault();
  try { await post('password/forgot', { email: e.target.elements.email.value }, 'Si el correo existe, te enviamos un enlace (vence en 30 minutos).'); } catch { /* ya mostrado */ }
};

// ---- Enlaces de correo: ?reset=TOKEN y ?verificar=TOKEN (el token sale de la barra de direcciones al usarse) ----
const tokenIn = (k) => { const t = query.get(k); if (t) history.replaceState(null, '', location.pathname); return t; };
const resetToken = tokenIn('reset');
const verifyToken = tokenIn('verificar');
if (resetToken) {
  $('guest').hidden = true; $('reset').hidden = false;
  $('reset').onsubmit = async (e) => {
    e.preventDefault();
    try { await post('password/reset', { token: resetToken, password: e.target.elements.password.value }, 'Contraseña actualizada. Ya puedes iniciar sesión.'); $('reset').hidden = true; await show(); setMode(true); } catch { /* ya mostrado */ }
  };
}
if (verifyToken) post('verify', { token: verifyToken }, 'Correo verificado ✓').then(() => show()).catch(() => {});
