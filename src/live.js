// Eventos en vivo por WebSocket con un Durable Object (API de hibernación: no cuesta mientras nadie escribe).
// Canal "public": avisa que la agenda cambió (el navegador vuelve a pedir /api/posts; nunca viaja contenido).
// Canal "admin": entradas al evento y cambios de inscritos; solo administración, validado en el servidor.
import { json, HttpError } from './http.js';
import { currentUser } from './auth.js';
import { audit } from './audit.js';

const MAX = { public: 400, admin: 20 };
const ADMIN_SECONDS = 10 * 60; // un socket de admin se cierra a los 10 min y el navegador lo reabre con sesión revalidada

export class LiveHub {
  constructor(ctx) {
    this.ctx = ctx;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/publish') {
      const { channels, event } = await request.json();
      const msg = JSON.stringify(event);
      for (const channel of channels) for (const ws of this.ctx.getWebSockets(channel)) { try { ws.send(msg); } catch { /* ya cerrado */ } }
      return new Response('ok');
    }
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Se esperaba un WebSocket.', { status: 426 });
    const channel = url.searchParams.get('channel');
    if (!MAX[channel]) return new Response('Canal inválido.', { status: 400 });
    if (this.ctx.getWebSockets(channel).length >= MAX[channel]) return new Response('Canal lleno.', { status: 503 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [channel]);
    if (channel === 'admin') {
      server.serializeAttachment({ exp: Date.now() + ADMIN_SECONDS * 1000 });
      if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + 60_000);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  // El cliente solo puede enviar "ping" (lo contesta el auto-response); cualquier otra cosa o algo grande cierra el socket.
  webSocketMessage(ws, message) { if (typeof message !== 'string' || message.length > 32) ws.close(1009, 'mensaje no permitido'); }
  webSocketClose(ws, code) { try { ws.close(code === 1005 ? 1000 : code); } catch { /* ya cerrado */ } }
  webSocketError(ws) { try { ws.close(1011, 'error'); } catch { /* ya cerrado */ } }

  async alarm() {
    const admins = this.ctx.getWebSockets('admin');
    for (const ws of admins) if ((ws.deserializeAttachment()?.exp ?? 0) < Date.now()) ws.close(4001, 'sesión por revalidar');
    if (this.ctx.getWebSockets('admin').length) await this.ctx.storage.setAlarm(Date.now() + 60_000);
  }
}

const hub = (env) => env.LIVE.get(env.LIVE.idFromName('hub'));

// Avisa a los canales indicados. Un fallo aquí nunca debe romper la acción que lo originó.
export async function publish(env, channels, event) {
  if (!env.LIVE) return;
  try {
    await hub(env).fetch('https://hub/publish', { method: 'POST', body: JSON.stringify({ channels, event }), signal: AbortSignal.timeout(2000) });
  } catch (error) { console.error('live:', error?.message); }
}

export async function connect({ request, env, base, user }) {
  if (!env.LIVE) throw new HttpError(501, 'Las actualizaciones en vivo no están disponibles.');
  if (request.headers.get('Upgrade') !== 'websocket') throw new HttpError(426, 'Se esperaba un WebSocket.');
  const url = new URL(request.url);
  const channel = url.searchParams.get('channel');
  if (!MAX[channel]) throw new HttpError(400, 'Canal inválido.');
  if (channel === 'admin') {
    // El rol se confirma en la base de datos (no solo en el JWT) justo antes de abrir el canal.
    const strict = user && await currentUser(request, env, base, { strict: true });
    if (strict?.role !== 'admin') { await audit(env, request, 'ws_denied', user?.id ?? null, 'admin'); throw new HttpError(strict ? 403 : 401, 'No tienes permiso.'); }
  }
  return hub(env).fetch(new Request(`https://hub/connect?channel=${channel}`, { headers: { Upgrade: 'websocket' } }));
}
