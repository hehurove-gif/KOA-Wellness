// Bitácora de seguridad (OWASP A09): cada evento va a D1 (consultable en el panel) y a console (Workers Logs, donde se puede alertar).
import { nowIso, json } from './http.js';

export async function audit(env, request, event, userId = null, detail = '') {
  const ip = request?.headers?.get('CF-Connecting-IP') || '';
  const line = { sec: true, event, userId, ip, detail: String(detail).slice(0, 200) };
  (/fail|denied|rate_limited|invalid|bad_/.test(event) ? console.warn : console.log)(JSON.stringify(line));
  try {
    await env.DB.prepare('INSERT INTO audit_log (at, event, user_id, ip, detail) VALUES (?1, ?2, ?3, ?4, ?5)').bind(nowIso(), event, userId, ip, line.detail).run();
    if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM audit_log WHERE at < ?1').bind(new Date(Date.now() - 90 * 864e5).toISOString()).run();
  } catch (error) { console.error('audit:', error?.message); } // la bitácora nunca rompe la petición
}

export async function recent({ env }) {
  const { results } = await env.DB.prepare(`SELECT a.id, a.at, a.event, a.ip, a.detail, u.email FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
    ORDER BY a.id DESC LIMIT 200`).all();
  return json(200, { events: results });
}
