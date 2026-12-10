// Menú móvil
const toggle = document.querySelector('.nav-toggle');
const menu = document.getElementById('menu');
toggle.addEventListener('click', () => {
  const open = menu.classList.toggle('open');
  toggle.setAttribute('aria-expanded', open);
});
menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
  menu.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false');
}));

// Animación al hacer scroll. Solo se oculta algo si este JS marca html.reveal-on (sin JS todo se ve).
if ('IntersectionObserver' in window) {
  document.documentElement.classList.add('reveal-on');
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); }
  }), { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
}

// Formulario (validación en cliente; sin backend aún)
document.getElementById('joinForm').addEventListener('submit', e => {
  e.preventDefault();
  const input = document.getElementById('email');
  const msg = document.getElementById('formMsg');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value.trim())) {
    msg.textContent = 'Escribe un correo válido.'; return;
  }
  msg.textContent = '¡Gracias! Pronto recibirás noticias de KOA Wellness.';
  input.value = '';
});

var yearEl = document.getElementById('year'); if (yearEl) yearEl.textContent = new Date().getFullYear();
