// Las pruebas de navegador (fases 1-5) parten con la elección de cookies ya hecha para que el banner no estorbe.
// La prueba de la Fase 6 NO usa esto: ahí se prueba el banner de verdad.
module.exports.launch = async (chromium, opts) => {
  const b = await chromium.launch(opts);
  const original = b.newContext.bind(b);
  b.newContext = async (o) => {
    const c = await original(o);
    await c.addInitScript(() => { try { localStorage.setItem('koaw_consent', JSON.stringify({ v: 1, ts: Date.now(), analitica: false, terceros: true })); } catch {} });
    return c;
  };
  return b;
};
