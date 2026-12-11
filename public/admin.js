import { api, el, say, money, when, card, TYPE, MODALITY } from './common.js';
import { mountGoogle } from './google.js';

const $ = (id) => document.getElementById(id);
const form = $('form');
const field = (name) => form.elements.namedItem(name);
const FIELDS = ['type', 'title', 'speaker', 'description', 'starts_at', 'modality', 'location', 'image_url', 'access_info'];
let editing = null;
let posts = [];

const fail = (error) => say($('msg'), error.message, true);

// Vista previa con la misma tarjeta que usa la agenda pública.
function preview() {
  const draft = Object.fromEntries(FIELDS.map((f) => [f, field(f).value]));
  draft.price = Math.round(Number(field('price').value) * 100) || 0;
  if (!draft.title) draft.title = 'Título de la publicación';
  const node = card(draft);
  node.querySelector('img')?.addEventListener('error', (e) => e.target.remove());
  $('preview').replaceChildren(node);
}
form.addEventListener('input', preview);

function fill(p) {
  FIELDS.forEach((f) => { field(f).value = p[f] ?? ''; });
  field('price').value = p.price / 100;
  field('published').checked = !!p.published;
  preview();
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
const edit = (p) => { editing = p.id; fill(p); $('formTitle').textContent = 'Editar publicación'; };
const duplicate = (p) => {
  editing = null; fill({ ...p, title: `${p.title} (copia)` }); field('published').checked = false;
  $('formTitle').textContent = 'Nueva publicación (copia)';
};
form.onreset = () => { editing = null; $('formTitle').textContent = 'Nueva publicación'; setTimeout(preview); };

const body = (p, published) => ({ ...Object.fromEntries(FIELDS.map((f) => [f, p[f] ?? ''])), price: p.price, published });

form.onsubmit = async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(FIELDS.map((f) => [f, field(f).value]));
  data.price = Math.round(Number(field('price').value) * 100);
  data.published = field('published').checked;
  try {
    await api(editing ? `admin/posts/${editing}` : 'admin/posts', editing ? 'PUT' : 'POST', data);
    form.reset(); say($('msg'), data.published ? 'Guardado y publicado.' : 'Guardado como borrador.');
    await load();
  } catch (error) { fail(error); }
  $('msg').scrollIntoView({ block: 'nearest' });
};

function row(p) {
  const act = (text, cls, fn) => el('button', { type: 'button', className: `btn btn-sm ${cls}`.trim(), textContent: text, onclick: fn });
  const toggle = act(p.published ? 'Pasar a borrador' : 'Publicar', p.published ? 'btn-ghost' : '', async () => {
    try { await api(`admin/posts/${p.id}`, 'PUT', body(p, !p.published)); say($('msg'), p.published ? 'Ahora es un borrador.' : 'Publicado.'); await load(); } catch (error) { fail(error); }
  });
  const del = act('Eliminar', 'btn-ghost', async () => {
    if (!confirm(`¿Eliminar "${p.title}"?`)) return;
    try { await api(`admin/posts/${p.id}`, 'DELETE'); form.reset(); say($('msg'), 'Eliminado.'); await load(); } catch (error) { fail(error); }
  });
  const meta = [TYPE[p.type], MODALITY[p.modality], money(p.price), when(p.starts_at)].filter(Boolean).join(' · ');
  return el('article', { className: 'panel' },
    el('div', { className: 'row' },
      el('div', {},
        el('span', { className: `chip ${p.published ? 'on' : ''}`, textContent: p.published ? 'Publicado' : 'Borrador' }),
        el('h3', { textContent: p.title }),
        p.speaker && el('p', { className: 'speaker', textContent: `Con ${p.speaker}` }),
        el('p', { textContent: meta })),
      el('div', { className: 'actions' },
        act('Editar', '', () => edit(p)), toggle, act('Duplicar', 'btn-ghost', () => duplicate(p)),
        el('a', { className: 'btn btn-sm btn-ghost', textContent: 'Inscritos', href: `asistencia.html?evento=${p.id}` }), del)));
}

function render() {
  const f = $('filter').value;
  const shown = posts.filter((p) => f === 'all' || (f === 'draft' ? !p.published : p.type === f));
  $('list').replaceChildren(...(shown.length ? shown.map(row) : [el('p', { textContent: posts.length ? 'No hay publicaciones con ese filtro.' : 'Aún no hay publicaciones.' })]));
}
$('filter').onchange = render;

async function load() { ({ posts } = await api('admin/posts')); render(); }

$('logout').onclick = async () => { await api('logout', 'POST', {}); location.reload(); };

function showPanel() {
  $('signin').hidden = true; $('msg').textContent = '';
  $('admin').hidden = $('logout').hidden = false;
  preview();
  return load().catch(fail);
}

try {
  const { user } = await api('me');
  if (user?.role === 'admin') await showPanel();
  else {
    $('signin').hidden = false;
    say($('msg'), user ? 'Esta cuenta no tiene permiso de administración.' : 'Inicia sesión con una cuenta de administración.', true);
    mountGoogle($('googleBtn'), {
      onDone: (u) => (u.role === 'admin' ? showPanel() : say($('msg'), 'Esta cuenta no tiene permiso de administración.', true)),
      onError: (m) => say($('msg'), m, true),
    });
  }
} catch (error) { fail(error); }
