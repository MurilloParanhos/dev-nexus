// Comportamentos do layout: faixa de aviso, menu lateral (celular) e menu da conta.

// 1) Faixa de aviso: ao fechar, guarda um cookie por 1 ano. O servidor lê o cookie
//    e não manda mais a faixa (ver ANNOUNCEMENT em src/app.js).
document.querySelectorAll('[data-announce-close]').forEach((button) => {
  button.addEventListener('click', () => {
    const bar = button.closest('[data-announcement-id]');
    const id = bar.dataset.announcementId;
    document.cookie = `announcement_closed=${id}; max-age=31536000; path=/; SameSite=Lax`;
    bar.remove();
  });
});

// 2) Menu lateral no celular: abre pelo ☰ e fecha pelo ✕, clicando fora ou com Esc.
(function sidebar() {
  const sidebarEl = document.getElementById('sidebar');
  const backdrop = document.querySelector('.sidebar-backdrop');
  const openButton = document.querySelector('[data-sidebar-open]');
  if (!sidebarEl || !openButton) return;

  function setOpen(open) {
    document.body.classList.toggle('sidebar-open', open);
    openButton.setAttribute('aria-expanded', String(open));
    backdrop.hidden = !open;
    if (open) sidebarEl.querySelector('a, button, summary')?.focus();
    else openButton.focus();
  }

  openButton.addEventListener('click', () => setOpen(true));
  document.querySelectorAll('[data-sidebar-close]').forEach((el) => {
    el.addEventListener('click', () => setOpen(false));
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.body.classList.contains('sidebar-open')) setOpen(false);
  });
})();

// 3) Menu da conta (<details>): fecha ao clicar fora dele ou com Esc.
document.querySelectorAll('[data-user-menu]').forEach((menu) => {
  document.addEventListener('click', (event) => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') menu.open = false;
  });
});
