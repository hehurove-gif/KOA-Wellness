// Sirve el Worker en Node (D1 en memoria) para pruebas de navegador.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import worker from '../worker.js';
import { createD1 } from './d1-shim.mjs';

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css' };
export async function serve(extra = {}) {
  const env = {
    DB: createD1(),
    SESSION_SECRET: 'prueba-secreto-de-sesion-con-mas-de-32-caracteres',
    PWNED_CHECK: 'off',
    ASSETS: {
      async fetch(req) {
        let p = new URL(req.url).pathname;
        if (p.endsWith('/')) p += 'index.html';
        try { return new Response(await readFile(new URL(`../public${p}`, import.meta.url)), { headers: { 'Content-Type': TYPES[p.split('.').pop()] || 'application/octet-stream' } }); }
        catch { return new Response('404', { status: 404 }); }
      },
    },
    ...extra,
  };
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const r = await worker.fetch(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }), env);
    const headers = Object.fromEntries([...r.headers].filter(([k]) => k !== 'set-cookie'));
    const cookies = r.headers.getSetCookie();
    if (cookies.length) headers['set-cookie'] = cookies;
    res.writeHead(r.status, headers);
    res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return { env, url: `http://127.0.0.1:${server.address().port}/wellness/`, close: () => { server.closeAllConnections(); server.close(); } };
}
