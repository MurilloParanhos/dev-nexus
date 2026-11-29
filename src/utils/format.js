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

// "Murillo Paranhos Machado" -> "MM" (primeira letra do primeiro e do último nome)
function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

// Data no fuso de Brasília: "29/11/2026"
function formatDate(value) {
  return new Date(value).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

module.exports = { formatBRL, statusLabel, initials, formatDate };
