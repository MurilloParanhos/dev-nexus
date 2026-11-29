const { query, withTransaction } = require('../db/pool');
const env = require('../config/env');
const AppError = require('../errors/AppError');
const pagsmile = require('./pagsmile.service');
const productService = require('./product.service');
const { notificationSchema } = require('../validators/payment.schemas');

// O sandbox da Pagsmile não permite pagar um Pix de verdade. Para demonstrar o fluxo
// completo, fora de produção existe a "simulação" (ver simulatePayment abaixo).
const SIMULATION_ENABLED = env.NODE_ENV !== 'production';

// Converte a linha do banco (snake_case) no formato que a API devolve (camelCase).
// Também escolhe o que expor: a resposta bruta do gateway, por exemplo, fica de fora.
function toPublic(row) {
  return {
    id: row.id,
    status: row.status,
    amountCents: row.amount_cents,
    currency: 'BRL',
    product: { id: Number(row.product_id), slug: row.product_slug, title: row.product_title },
    pixCode: row.pix_code,
    gatewayChargeId: row.gateway_charge_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const SELECT_WITH_PRODUCT = `
  SELECT p.*, pr.slug AS product_slug, pr.title AS product_title
    FROM payments p
    JOIN products pr ON pr.id = p.product_id`;

/**
 * Máquina de estados do pagamento: para cada status novo, de quais status
 * ele pode vir. Ex.: só dá para estornar (refunded) o que foi aprovado.
 * Qualquer outra transição é ignorada — isso protege contra eventos
 * repetidos ou fora de ordem (ex.: um "pending" atrasado chegando depois do "approved").
 */
const ALLOWED_FROM = {
  approved: ['pending'],
  declined: ['pending'],
  failed: ['pending'],
  cancelled: ['pending'],
  expired: ['pending'],
  refunded: ['approved'],
  pending: [],
};

/**
 * Aplica um novo status vindo de fora (webhook ou consulta) e registra o evento.
 * O UPDATE só acontece se o status atual estiver na lista permitida — a checagem
 * e a gravação são um único comando SQL, então dois eventos simultâneos não
 * conseguem "passar" os dois.
 * @param {string|null} newStatus  status interno; null = status do gateway que não usamos
 * @param {string} gatewayStatus   status original da Pagsmile (fica registrado no evento)
 * @returns {Promise<boolean>} true se o status mudou
 */
async function applyStatusChange({ paymentId, newStatus, gatewayStatus, source, payload }) {
  return withTransaction(async (client) => {
    let applied = false;
    if (newStatus) {
      const result = await client.query(
        `UPDATE payments SET status = $2, updated_at = now()
          WHERE id = $1 AND status = ANY($3::text[])`,
        [paymentId, newStatus, ALLOWED_FROM[newStatus] || []],
      );
      applied = result.rowCount === 1;
    }

    await client.query(
      `INSERT INTO payment_events (payment_id, source, status, applied, payload)
       VALUES ($1, $2, $3, $4, $5)`,
      [paymentId, source, newStatus || gatewayStatus, applied, payload],
    );
    return applied;
  });
}

/**
 * Busca um pagamento, mas só se ele pertencer ao usuário.
 * Se for de outra pessoa, responde "não encontrado" (404) em vez de "proibido" (403):
 * assim não revelamos nem que aquele pagamento existe.
 */
async function getPaymentForUser(paymentId, userId) {
  const { rows } = await query(`${SELECT_WITH_PRODUCT} WHERE p.id = $1 AND p.user_id = $2`, [
    paymentId,
    userId,
  ]);
  if (!rows[0]) throw new AppError('Pagamento não encontrado', 404);
  return toPublic(rows[0]);
}

// Histórico de compras do usuário, mais recentes primeiro.
async function listPaymentsForUser(userId) {
  const { rows } = await query(
    `${SELECT_WITH_PRODUCT} WHERE p.user_id = $1 ORDER BY p.created_at DESC`,
    [userId],
  );
  return rows.map(toPublic);
}

/**
 * Fluxo de criação de um pagamento Pix:
 * 1. Confere se o e-book existe e pega o preço DO BANCO (nunca do navegador,
 *    senão alguém poderia mandar "price=0,01").
 * 2. Grava o pagamento como "pending" ANTES de chamar o gateway: assim temos um id
 *    para mandar como out_trade_no e fica registrada a tentativa mesmo se o gateway falhar.
 * 3. Chama a Pagsmile (o CPF vai só para o gateway; não é salvo no nosso banco).
 * 4. Salva o que o gateway devolveu (id da cobrança, status, código Pix).
 * @param {{ name: string, email: string, cpf: string }} customer
 */
async function createPayment({ userId, productId, customer }) {
  const product = await productService.findActiveById(productId);
  if (!product) throw new AppError('E-book não encontrado', 404);

  const { rows } = await query(
    `INSERT INTO payments (user_id, product_id, amount_cents)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [userId, product.id, product.price_cents],
  );
  const paymentId = rows[0].id;

  let charge;
  try {
    charge = await pagsmile.createPixCharge({
      reference: paymentId,
      amountCents: product.price_cents,
      subject: `E-book: ${product.title}`,
      buyerId: userId,
      customer,
    });
  } catch (err) {
    // Marca a tentativa como falha para não ficar um "pending" eterno no histórico.
    await query(
      `UPDATE payments SET status = 'failed', gateway_response = $2, updated_at = now()
        WHERE id = $1`,
      [paymentId, { error: err.message }],
    );
    throw err;
  }

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE payments
          SET gateway_charge_id = $2, status = $3, pix_code = $4,
              gateway_response = $5, updated_at = now()
        WHERE id = $1`,
      [paymentId, charge.chargeId, charge.status, charge.pixCode, charge.raw],
    );
    await client.query(
      `INSERT INTO payment_events (payment_id, source, status, applied, payload)
       VALUES ($1, 'gateway_create', $2, true, $3)`,
      [paymentId, charge.status, charge.raw],
    );
  });

  return getPaymentForUser(paymentId, userId);
}

/**
 * Consulta o status na Pagsmile (POST /trade/query) e atualiza o nosso banco.
 * Útil quando um webhook se perdeu ou ainda não chegou.
 */
async function syncPaymentStatus({ paymentId, userId }) {
  const payment = await getPaymentForUser(paymentId, userId);
  if (!payment.gatewayChargeId) {
    throw new AppError('Este pagamento não tem cobrança no gateway para consultar.', 409);
  }

  const result = await pagsmile.getChargeStatus({
    chargeId: payment.gatewayChargeId,
    reference: payment.id,
  });
  await applyStatusChange({
    paymentId,
    newStatus: result.status,
    gatewayStatus: result.gatewayStatus,
    source: 'status_query',
    payload: result.raw,
  });

  return getPaymentForUser(paymentId, userId);
}

/**
 * Processa uma notificação (webhook) da Pagsmile.
 * 1. Confere a assinatura (Pagsmile-Signature) sobre o corpo BRUTO.
 * 2. Valida os campos.
 * 3. Acha o pagamento pelo id da cobrança e confere se o out_trade_no bate.
 * 4. Aplica o status (respeitando a máquina de estados) e registra o evento.
 * @returns {{ applied: boolean, reason?: string }}
 */
async function receiveNotification({ rawBody, signature }) {
  if (!pagsmile.verifyNotificationSignature(rawBody, signature)) {
    throw new AppError('Assinatura inválida', 401);
  }

  let body;
  try {
    body = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new AppError('Payload inválido', 400);
  }
  const parsed = notificationSchema.safeParse(body);
  if (!parsed.success) throw new AppError('Payload inválido', 400);

  const event = pagsmile.parseNotification(parsed.data);

  const { rows } = await query('SELECT id FROM payments WHERE gateway_charge_id = $1', [
    event.chargeId,
  ]);
  if (!rows[0]) return { applied: false, reason: 'payment_not_found' };
  // O out_trade_no é o NOSSO id do pagamento: se não bater, algo está errado.
  if (event.reference !== rows[0].id) return { applied: false, reason: 'reference_mismatch' };

  const applied = await applyStatusChange({
    paymentId: rows[0].id,
    newStatus: event.status,
    gatewayStatus: event.gatewayStatus,
    source: 'webhook',
    payload: parsed.data,
  });
  if (applied) return { applied: true };
  return { applied: false, reason: event.status ? 'transition_ignored' : 'status_ignored' };
}

/**
 * Ambiente de testes: o sandbox da Pagsmile não permite pagar o Pix. Aqui montamos
 * uma notificação no formato DOCUMENTADO pela Pagsmile, assinamos com o nosso
 * segredo e processamos pelo MESMO caminho do webhook real (assinatura, validação,
 * máquina de estados). Desativado em produção.
 */
const SIMULATION_STATUS = { approve: 'SUCCESS', decline: 'REFUSED' };

async function simulatePayment({ paymentId, userId, action }) {
  if (!SIMULATION_ENABLED) throw new AppError('Simulação indisponível neste ambiente', 404);

  const payment = await getPaymentForUser(paymentId, userId);
  if (payment.status !== 'pending' || !payment.gatewayChargeId) {
    throw new AppError('Este pagamento não está mais aguardando pagamento.', 409);
  }

  const notification = pagsmile.buildNotification({
    chargeId: payment.gatewayChargeId,
    reference: payment.id,
    amountCents: payment.amountCents,
    pagsmileStatus: SIMULATION_STATUS[action],
  });
  const rawBody = Buffer.from(JSON.stringify(notification));
  await receiveNotification({ rawBody, signature: pagsmile.signNotification(rawBody) });

  return getPaymentForUser(paymentId, userId);
}

module.exports = {
  SIMULATION_ENABLED,
  createPayment,
  getPaymentForUser,
  listPaymentsForUser,
  syncPaymentStatus,
  receiveNotification,
  simulatePayment,
};
