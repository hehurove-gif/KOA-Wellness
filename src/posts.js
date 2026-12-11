// Publicaciones: listado público y CRUD de administración.
import { json, HttpError, nowIso, readJson } from './http.js';
import { publish } from './live.js';
import { audit } from './audit.js';

// 'platica' es el tipo interno de las conferencias (Salud 360): en el sitio se muestra como "Conferencia".
const TYPES = ['curso', 'platica', 'contenido'];
const MODALITIES = ['', 'presencial', 'en_linea', 'hibrida'];
const PUBLIC = 'id, type, title, description, starts_at, location, price, image_url, speaker, modality';

function clean(body) {
  const text = (k, max) => {
    const v = String(body[k] ?? '').trim();
    if (v.length > max) throw new HttpError(422, `El campo ${k} es demasiado largo.`);
    return v;
  };
  const p = {
    type: text('type', 20), title: text('title', 120), description: text('description', 4000),
    starts_at: text('starts_at', 16) || null, location: text('location', 160), price: Number(body.price ?? 0),
    image_url: text('image_url', 500), access_info: text('access_info', 1000), published: body.published ? 1 : 0,
    speaker: text('speaker', 160), modality: text('modality', 20),
  };
  if (!TYPES.includes(p.type)) throw new HttpError(422, 'Tipo inválido.');
  if (!MODALITIES.includes(p.modality)) throw new HttpError(422, 'Modalidad inválida.');
  if (!p.title) throw new HttpError(422, 'Escribe un título.');
  if (p.starts_at && !(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(p.starts_at) && !Number.isNaN(Date.parse(p.starts_at)))) throw new HttpError(422, 'Fecha inválida.');
  // Centavos. 0 = gratis; Stripe no cobra menos de $10 MXN.
  if (!Number.isInteger(p.price) || p.price < 0 || (p.price > 0 && p.price < 1000) || p.price > 10_000_000) {
    throw new HttpError(422, 'El precio debe ser 0 (gratis) o entre $10 y $100,000 MXN.');
  }
  if (p.image_url && !/^https:\/\/[^\s"'<>]+$/.test(p.image_url)) throw new HttpError(422, 'La imagen debe ser un enlace https.');
  return p;
}

export async function listPublic({ env }) {
  const { results } = await env.DB.prepare(`SELECT ${PUBLIC} FROM posts WHERE published = 1 ORDER BY starts_at IS NULL, starts_at, created_at DESC`).all();
  return json(200, { posts: results });
}

export async function listAll({ env }) {
  const { results } = await env.DB.prepare('SELECT * FROM posts ORDER BY created_at DESC').all();
  return json(200, { posts: results });
}

export async function create({ request, env, user }) {
  const p = clean(await readJson(request));
  const id = crypto.randomUUID();
  await env.DB.prepare(`INSERT INTO posts (id, type, title, description, starts_at, location, price, image_url, access_info, published, speaker, modality, created_at, updated_at)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?13)`)
    .bind(id, p.type, p.title, p.description, p.starts_at, p.location, p.price, p.image_url, p.access_info, p.published, p.speaker, p.modality, nowIso()).run();
  await audit(env, request, 'post_create', user.id, id);
  await publish(env, ['public', 'admin'], { type: 'posts' });
  return json(201, { id });
}

export async function update({ request, env, params, user }) {
  const p = clean(await readJson(request));
  const r = await env.DB.prepare(`UPDATE posts SET type=?2, title=?3, description=?4, starts_at=?5, location=?6, price=?7, image_url=?8,
    access_info=?9, published=?10, speaker=?11, modality=?12, updated_at=?13 WHERE id=?1`)
    .bind(params[0], p.type, p.title, p.description, p.starts_at, p.location, p.price, p.image_url, p.access_info, p.published, p.speaker, p.modality, nowIso()).run();
  if (!r.meta.changes) throw new HttpError(404, 'No existe la publicación.');
  await audit(env, request, 'post_update', user.id, params[0]);
  await publish(env, ['public', 'admin'], { type: 'posts' });
  return json(200, { ok: true });
}

export async function remove({ request, env, params, user }) {
  // Con boletos (o un pago abierto) no se borra: se perdería el registro de quién pagó.
  const used = await env.DB.prepare(`SELECT 1 FROM registrations WHERE post_id = ?1
    AND (status IN ('paid','processing','review','refunded') OR (status = 'pending' AND expires_at > ?2))`)
    .bind(params[0], Math.floor(Date.now() / 1000)).first();
  if (used) throw new HttpError(409, 'Tiene boletos o pagos abiertos: quítale "Publicado" en lugar de eliminarla.');
  await env.DB.prepare('DELETE FROM registrations WHERE post_id = ?1').bind(params[0]).run();
  const r = await env.DB.prepare('DELETE FROM posts WHERE id = ?1').bind(params[0]).run();
  if (!r.meta.changes) throw new HttpError(404, 'No existe la publicación.');
  await audit(env, request, 'post_delete', user.id, params[0]);
  await publish(env, ['public', 'admin'], { type: 'posts' });
  return json(200, { ok: true });
}
