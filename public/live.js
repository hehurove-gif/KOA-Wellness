// Tiempo real por WebSocket (Durable Object). Si no hay conexión o el servidor no lo ofrece, la página sigue funcionando igual.
import { api } from './common.js';

// channel: 'public' | 'admin'. onEvent(evento). Devuelve { close() }.
export function connectLive(channel, onEvent) {
  let ws, timer, ping, tries = 0, stopped = false;
  const url = new URL(`api/live?channel=${channel}`, location.href);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';

  const retry = () => {
    if (stopped) return;
    clearTimeout(timer);
    // Retroceso exponencial con jitter, máx. 30 s.
    timer = setTimeout(open, Math.min(30000, 1000 * 2 ** tries++) * (0.5 + Math.random() / 2));
  };
  async function open() {
    if (stopped || document.hidden) { if (!stopped) document.addEventListener('visibilitychange', open, { once: true }); return; }
    // El canal admin vence a los 10 min: se confirma la sesión antes de reconectar.
    if (channel === 'admin') { try { await api('me'); } catch { return retry(); } }
    ws = new WebSocket(url);
    ws.onopen = () => { tries = 0; clearInterval(ping); ping = setInterval(() => ws.readyState === 1 && ws.send('ping'), 30000); onEvent({ type: 'open' }); };
    ws.onmessage = (m) => { if (m.data === 'pong') return; try { onEvent(JSON.parse(m.data)); } catch { /* ignora basura */ } };
    ws.onclose = () => { clearInterval(ping); if (ws.__ok !== false) retry(); };
    ws.onerror = () => {};
  }
  open();
  return { close() { stopped = true; clearTimeout(timer); clearInterval(ping); ws?.close(); } };
}
