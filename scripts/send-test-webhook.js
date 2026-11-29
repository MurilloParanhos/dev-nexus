// Dispara um webhook de teste para a loja, no formato da notificação da Pagsmile
// e assinado com o PAGSMILE_WEBHOOK_SECRET do .env (header Pagsmile-Signature).
//
// Uso (PowerShell):
//   npm run webhook:test -- <id_do_pedido> [STATUS] [URL_BASE]
// Exemplos:
//   npm run webhook:test -- 1b2c3d4e-...-9f SUCCESS
//   npm run webhook:test -- 1b2c3d4e-...-9f REFUSED
//   npm run webhook:test -- 1b2c3d4e-...-9f SUCCESS https://xxxx.ngrok-free.app
//
// O id do pedido aparece na tela do pagamento ("Pedido"). O script busca no banco o
// id da cobrança na Pagsmile (trade_no) e o valor, e monta a notificação com eles.
// STATUS usa os nomes da Pagsmile: SUCCESS, REFUSED, EXPIRED, CANCEL, REFUNDED...
const pagsmile = require('../src/services/pagsmile.service');
const { pool } = require('../src/db/pool');
const env = require('../src/config/env');

async function main() {
  const [paymentId, status = 'SUCCESS', baseUrl = `http://localhost:${env.PORT}`] =
    process.argv.slice(2);
  if (!paymentId) {
    console.error('Uso: npm run webhook:test -- <id_do_pedido> [STATUS] [URL_BASE]');
    process.exitCode = 1;
    return;
  }

  const { rows } = await pool.query(
    'SELECT id, gateway_charge_id, amount_cents FROM payments WHERE id::text = $1',
    [paymentId],
  );
  if (!rows[0] || !rows[0].gateway_charge_id) {
    console.error('Pedido não encontrado ou sem cobrança na Pagsmile.');
    process.exitCode = 1;
    return;
  }

  const body = JSON.stringify(
    pagsmile.buildNotification({
      chargeId: rows[0].gateway_charge_id,
      reference: rows[0].id,
      amountCents: rows[0].amount_cents,
      pagsmileStatus: status.toUpperCase(),
    }),
  );

  const url = `${baseUrl.replace(/\/$/, '')}/api/webhooks/pagsmile`;
  console.log(`POST ${url}`);
  console.log(body);

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Pagsmile-Signature': pagsmile.signNotification(body),
    },
    body,
  });
  console.log(`HTTP ${res.status}`, await res.text());
}

main()
  .catch((err) => {
    console.error('Falha ao enviar (o servidor está rodando?):', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
