const paymentService = require('../services/payment.service');

// POST /api/webhooks/pagsmile — notificação (notify_url) enviada pela Pagsmile.
async function receive(req, res) {
  // req.rawBody = corpo exatamente como chegou (guardado pelo express.json em app.js).
  // A assinatura é calculada sobre esses bytes; re-serializar o JSON poderia mudar
  // espaços ou a ordem dos campos e quebrar a verificação.
  const result = await paymentService.receiveNotification({
    rawBody: req.rawBody,
    signature: req.get('Pagsmile-Signature'),
  });

  if (!result.applied) {
    console.log(`[webhook] notificação recebida e ignorada: ${result.reason}`);
  }

  // A Pagsmile exige HTTP 200 com o texto "success"; sem isso, ela reenvia a
  // notificação (10, 30, 60, 120, 360 e 840 minutos depois). Respondemos "success"
  // também para eventos ignorados: reenviar não mudaria nada.
  return res.status(200).type('text/plain').send('success');
}

module.exports = { receive };
