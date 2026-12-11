// Botón "Continuar con Google" (Google Identity Services). Solo aparece si el sitio tiene GOOGLE_CLIENT_ID.
import { api } from './common.js';

let loading;
const loadGsi = () => (loading ??= new Promise((ok, fail) => {
  if (window.google?.accounts?.id) return ok();
  const s = Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client', async: true });
  s.onload = ok; s.onerror = () => fail(new Error('gsi'));
  document.head.append(s);
}));

// box: contenedor donde se dibuja el botón; onDone(user) al iniciar sesión; onError(mensaje) si falla.
export async function mountGoogle(box, { onDone, onError }) {
  try {
    const { googleClientId } = await api('config');
    if (!googleClientId) return false;
    const consent = window.KOAConsent;
    if (consent && !consent.has('terceros')) {
      // Sin consentimiento no se carga nada de Google: se ofrece un botón que lo pide al usarse.
      const ask = Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn-ghost', textContent: 'Continuar con Google' });
      const note = Object.assign(document.createElement('small'), { textContent: 'Al usarlo se cargan los servicios de Google, que pueden guardar cookies.' });
      ask.onclick = () => consent.set({ terceros: true });
      box.replaceChildren(ask, note); box.hidden = false;
      let drawn = false;
      window.addEventListener('koa:consent', (e) => { if (e.detail.terceros && !drawn) { drawn = true; draw().catch(() => {}); } });
      return true;
    }
    return await draw();
    async function draw() {
    box.replaceChildren();
    await loadGsi();
    window.google.accounts.id.initialize({
      client_id: googleClientId,
      callback: async ({ credential }) => {
        try { onDone((await api('google', 'POST', { credential, accept: true })).user); } catch (error) { onError(error.message); }
      },
    });
    window.google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'es', width: Math.min(320, box.clientWidth || 320) });
    box.hidden = false;
    return true;
    }
  } catch { return false; } // sin red o bloqueado: queda el formulario de correo
}
