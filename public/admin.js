import { api, el, say, money, when, TYPE } from './common.js';

const $ = (id) => document.getElementById(id);
const form = $('form');
const field = (name) => form.elements.namedItem(name);
const FIELDS = ['type', 'title', 'description', 'starts_at', 'location', 'image_url', 'access_info'];
let editing = null;
const STATUS = { paid: 'Confirmado', processing: 'Pago en proceso', review: 'REVISAR', refunded: 'Reembolsado' };

const fail = (error) => say($('msg'), error.message, true);

function edit(p) {
  editing = p.id;
  FIELDS.forEach((f) => { field(f).value = p[f] ?? ''; });
  field('price').value = p.price / 100;
  field('published').checked = !!p.published;
  $('formTitle').textContent = 'Editar publicación';
  form.scrollIntoView();
}
form.onreset = () => { editing = null; $('formTitle').textContent = 'Nueva publicación'; };

form.onsubmit = async (e) => {
  e.preventDefault();
  const body = Object.fromEntries(FIELDS.map((f) => [f, field(f).value]));
  body.price = Math.round(Number(field('price').value) * 100);
  body.published = field('published').checked;
  try {
    await api(editing ? `admin/posts/${editing}` : 'admin/posts', editing ? 'PUT' : 'POST', body);
    form.reset(); say($('msg'), 'Guardado.');
    await load();
  } catch (error) { fail(error); }
  $('msg').scrollIntoView({ block: 'nearest' });
};

function row(p) {
  const del = el('button', { type: 'button', className: 'btn btn-sm btn-ghost', textContent: 'Eliminar' });
  del.onclick = async () => {
    if (!confirm(`¿Eliminar "${p.title}"?`)) return;
    try { await api(`admin/posts/${p.id}`, 'DELETE'); form.reset(); say($('msg'), 'Eliminado.'); await load(); } catch (error) { fail(error); }
  };
  const ed = el('button', { type: 'button', className: 'btn btn-sm', textContent: 'Editar' });
  ed.onclick = () => edit(p);
  const list = el('div', { hidden: true });
  const who = el('button', { type: 'button', className: 'btn btn-sm btn-ghost', textContent: 'Inscritos' });
  who.onclick = async () => {
    list.hidden = !list.hidden;
    if (list.hidden) return;
    try {
      const { attendees } = await api(`admin/posts/${p.id}/registrations`);
      list.replaceChildren(...(attendees.length ? attendees.map((a) => el('p', {
        textContent: [a.name, a.email, STATUS[a.status], money(a.amount), a.notes].filter(Boolean).join(' · '),
      })) : [el('p', { textContent: 'Sin inscritos todavía.' })]));
    } catch (error) { fail(error); }
  };
  const actions = el('div', { className: 'actions' }, ed, who, del);
  return el('article', { className: 'panel' },
    el('div', { className: 'row' },
      el('div', {}, el('h3', { textContent: p.title }),
        el('p', { textContent: [TYPE[p.type], p.published ? 'Publicado' : 'Borrador', money(p.price), when(p.starts_at)].filter(Boolean).join(' · ') })),
      actions),
    list);
}

async function load() {
  const { posts } = await api('admin/posts');
  $('list').replaceChildren(...(posts.length ? posts.map(row) : [el('p', { textContent: 'Aún no hay publicaciones.' })]));
}

$('logout').onclick = async () => { await api('logout', 'POST', {}); location.href = 'cuenta.html'; };

try {
  const { user } = await api('me');
  if (user?.role !== 'admin') {
    say($('msg'), 'Este panel es solo para administradores. Inicia sesión en "Mi cuenta".', true);
    $('msg').after(el('a', { href: 'cuenta.html', textContent: 'Ir a Mi cuenta' }));
  } else {
    $('admin').hidden = $('logout').hidden = false;
    await load();
  }
} catch (error) { fail(error); }
