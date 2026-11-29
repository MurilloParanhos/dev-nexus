// Evita clique duplo no "Gerar Pix" (que criaria dois pagamentos):
// ao enviar, desabilita o botão e mostra que está processando.
document.querySelectorAll('form[data-once]').forEach((form) => {
  form.addEventListener('submit', () => {
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = 'Gerando Pix...';
  });
});
