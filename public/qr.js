// QR del boleto con el logo KOA al centro (mismo enfoque que github.com/hehurove-gif/QR):
// módulos cuadrados de tamaño entero y corrección "H" para tolerar el logo.
const loadScript = new Promise((ok, fail) => {
  const s = Object.assign(document.createElement('script'), { src: 'vendor/qrcode.js', onload: ok, onerror: fail });
  document.head.append(s);
});
const logo = new Promise((ok) => {
  const img = Object.assign(new Image(), { onload: () => ok(img), onerror: () => ok(null) });
  img.src = 'qr-logo.png';
});

export async function ticketQR(text) {
  await loadScript;
  const img = await logo;
  const qr = window.qrcode(0, 'H');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const block = 12;
  const margin = block * 4;
  const canvas = Object.assign(document.createElement('canvas'), { width: n * block + margin * 2, height: n * block + margin * 2, className: 'qr' });
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Código QR de tu boleto');
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#26402a';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(margin + c * block, margin + r * block, block, block);
  if (img) {
    const w = n * block * 0.24;
    const h = w * (img.height / img.width);
    const pad = block / 2;
    ctx.fillStyle = '#fff';
    ctx.fillRect((canvas.width - w) / 2 - pad, (canvas.height - h) / 2 - pad, w + pad * 2, h + pad * 2);
    ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  }
  return canvas;
}
