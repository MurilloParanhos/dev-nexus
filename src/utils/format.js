// Funções de apresentação usadas nas views (registradas em app.locals).

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

// 2990 -> "R$ 29,90"
function formatBRL(cents) {
  return brl.format(cents / 100);
}

const STATUS_LABELS = {
  pending: 'Aguardando pagamento',
  approved: 'Pago',
  declined: 'Recusado',
  failed: 'Falhou',
  cancelled: 'Cancelado',
  expired: 'Expirado',
  refunded: 'Estornado',
};

function statusLabel(status) {
  return STATUS_LABELS[status] || status;
}

module.exports = { formatBRL, statusLabel };
