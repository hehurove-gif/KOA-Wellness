// Correo transaccional con Resend (https://resend.com). Sin RESEND_API_KEY el sitio funciona igual, solo sin recuperar contraseña ni verificar correo.
export const mailEnabled = (env) => !!(env.RESEND_API_KEY && env.MAIL_FROM);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export async function sendMail(env, { to, subject, text }) {
  if (!mailEnabled(env)) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text, html: `<p>${esc(text).replace(/\n\n/g, '</p><p>').replace(/\n/g, '<br>')}</p>` }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) console.error('mail: respuesta', res.status);
    return res.ok;
  } catch (error) { console.error('mail:', error?.message); return false; }
}
