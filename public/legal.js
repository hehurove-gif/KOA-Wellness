// Datos del responsable que aparecen en Privacidad, Términos y Cookies. EDITAR AQUÍ (un solo lugar) antes de publicar.
// Mientras un dato esté vacío, la página muestra "[PENDIENTE: …]" resaltado para que no se publique sin completarlo.
// `version` debe coincidir con TERMS_VERSION de src/legal.js: súbela cuando cambie el texto legal (hay prueba que lo verifica).
export const LEGAL = {
  version: '2026-12-11',
  fecha: '11 de diciembre de 2026',
  razonSocial: '',      // p. ej. "KOA Esports S.A. de C.V."
  domicilio: '',        // domicilio fiscal completo del responsable
  correoPrivacidad: '', // correo para derechos ARCO y dudas de privacidad
  jurisdiccion: '',     // p. ej. "Ciudad de México"
};
for (const node of document.querySelectorAll('[data-legal]')) {
  const key = node.dataset.legal;
  if (key === 'version' || key === 'fecha' || LEGAL[key]) {
    node.textContent = LEGAL[key];
    if (key === 'correoPrivacidad') node.replaceChildren(Object.assign(document.createElement('a'), { href: `mailto:${LEGAL[key]}`, textContent: LEGAL[key] }));
  } else node.classList.add('ph');
}
