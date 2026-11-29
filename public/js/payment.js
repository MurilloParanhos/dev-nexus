// Botão "Copiar" do código Pix.
document.querySelectorAll('[data-copy]').forEach((button) => {
  button.addEventListener('click', async () => {
    const input = document.querySelector(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(input.value);
      button.textContent = 'Copiado!';
    } catch {
      // Sem permissão de área de transferência: seleciona o texto para o usuário copiar.
      input.select();
      button.textContent = 'Use Ctrl+C';
    }
    setTimeout(() => { button.textContent = 'Copiar'; }, 2000);
  });
});

// Atualização automática do status (polling):
// enquanto o pagamento estiver pendente, pergunta à nossa API a cada 5 segundos.
// Quando o status mudar (ex.: um webhook confirmou o pagamento), recarrega a página.
(function pollStatus() {
  const el = document.querySelector('[data-payment-id]');
  if (!el || el.dataset.status !== 'pending') return;

  const INTERVAL_MS = 5000;
  const MAX_ATTEMPTS = 120; // para de perguntar depois de ~10 minutos
  let attempts = 0;

  const timer = setInterval(async () => {
    attempts += 1;
    if (attempts > MAX_ATTEMPTS) return clearInterval(timer);
    try {
      const res = await fetch(`/api/payments/${el.dataset.paymentId}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      const payment = await res.json();
      if (payment.status !== el.dataset.status) {
        clearInterval(timer);
        window.location.reload();
      }
    } catch {
      // Falha de rede momentânea: tenta de novo no próximo ciclo.
    }
  }, INTERVAL_MS);
})();
