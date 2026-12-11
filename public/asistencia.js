// Lista de asistentes por evento y control de acceso con la cámara (jsQR, como en plantilla-stripe).
import { api, el, say, when } from './common.js';
import { connectLive } from './live.js';

const $ = (id) => document.getElementById(id);
const STATUS = { paid: 'Boleto pagado', processing: 'Pago en proceso', review: 'REVISAR PAGO', refunded: 'Reembolsado' };
const time = (iso) => new Date(iso).toLocaleString('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'short', timeStyle: 'short' });
let people = [];
let stream = null;

const fail = (error) => say($('msg'), error.message, true);

function render() {
  const q = $('search').value.trim().toLowerCase();
  const paid = people.filter((p) => p.status === 'paid');
  $('count').textContent = `${paid.length} con boleto · ${paid.filter((p) => p.checked_in_at).length} ya entraron`;
  const shown = people.filter((p) => `${p.name} ${p.email}`.toLowerCase().includes(q));
  $('list').replaceChildren(...(shown.length ? shown.map((p) => {
    let action = null;
    if (p.status === 'paid' && !p.checked_in_at) {
      action = el('button', { type: 'button', className: 'btn btn-sm', textContent: 'Marcar entrada' });
      action.onclick = () => checkIn(p.code);
    }
    return el('article', { className: 'panel row' },
      el('div', {}, el('h3', { textContent: p.name }),
        el('p', { textContent: [p.email, STATUS[p.status], p.checked_in_at && `Entró ${time(p.checked_in_at)}`, p.notes].filter(Boolean).join(' · ') })),
      action);
  }) : [el('p', { textContent: 'Sin personas que mostrar.' })]));
}

async function load() {
  const id = $('event').value;
  if (!id) return;
  const { attendees } = await api(`admin/posts/${id}/registrations`);
  if (id !== $('event').value) return; // se cambió de evento mientras cargaba
  people = attendees;
  render();
}

const RESULT = {
  ok: (r) => `✓ Pasa: ${r.name}`,
  repeated: (r) => `⚠ ${r.name} ya había entrado (${time(r.checked_in_at)})`,
  unpaid: (r) => `✕ No pasa: el boleto de ${r.name} no está pagado`,
  other_event: (r) => `✕ No pasa: el boleto de ${r.name} es de otro evento (${r.title})`,
  unknown: () => '✕ No pasa: código no reconocido',
};

async function checkIn(code) {
  const box = $('result');
  try {
    const r = await api('admin/checkin', 'POST', { postId: $('event').value, code });
    box.textContent = RESULT[r.result](r);
    box.dataset.result = r.result;
    box.hidden = false;
    await load();
  } catch (error) { fail(error); }
}

function stop() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  $('video').hidden = true;
  $('scan').textContent = 'Escanear QR';
}

async function start() {
  const video = $('video');
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    video.srcObject = stream;
    video.hidden = false;
    await video.play();
  } catch { stop(); fail(new Error('No se pudo abrir la cámara. Revisa los permisos o usa "Marcar entrada".')); return; }
  $('scan').textContent = 'Detener cámara';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let last = '';
  let seenAt = 0;
  let busy = false;
  const tick = async () => {
    if (!stream) return;
    if (!busy && video.videoWidth) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0);
      const code = window.jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data;
      if (code) {
        // El mismo QR frente a la cámara no se vuelve a enviar hasta que se retire unos segundos.
        const again = code === last && Date.now() - seenAt < 4000;
        last = code; seenAt = Date.now();
        if (!again) { busy = true; navigator.vibrate?.(80); await checkIn(code); busy = false; }
      }
    }
    setTimeout(tick, 150);
  };
  tick();
}

// CSV para Excel; un nombre que empiece como fórmula se neutraliza.
function download() {
  const cell = (v) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  const rows = [['Nombre', 'Correo', 'Estado', 'Entrada'], ...people.map((p) => [p.name, p.email, STATUS[p.status], p.checked_in_at ? time(p.checked_in_at) : ''])];
  const url = URL.createObjectURL(new Blob([`﻿${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv' }));
  el('a', { href: url, download: 'asistentes.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$('scan').onclick = () => (stream ? stop() : start());
$('csv').onclick = download;
$('search').oninput = render;
$('event').onchange = () => { people = []; $('result').hidden = true; render(); load().catch(fail); };
$('logout').onclick = async () => { await api('logout', 'POST', {}); location.href = 'cuenta.html'; };

try {
  const { user } = await api('account').catch(() => ({ user: null })); // /account confirma sesión y rol en la base de datos
  if (user?.role !== 'admin') {
    say($('msg'), 'Esta página es solo para administradores.', true);
  } else {
    $('app').hidden = $('logout').hidden = false;
    const { posts } = await api('admin/posts');
    $('event').replaceChildren(...posts.map((p) => el('option', { value: p.id, textContent: [p.title, when(p.starts_at)].filter(Boolean).join(' — ') })));
    const wanted = new URLSearchParams(location.search).get('evento');
    if (posts.some((p) => p.id === wanted)) $('event').value = wanted;
    if (!posts.length) say($('msg'), 'Primero crea una publicación.');
    await load();
    // En vivo: otra puerta registra una entrada o alguien se inscribe → la lista se actualiza sola.
    connectLive('admin', (e) => { if (['checkin', 'registration'].includes(e.type) && e.post_id === $('event').value) load().catch(() => {}); });
  }
} catch (error) { fail(error); }
