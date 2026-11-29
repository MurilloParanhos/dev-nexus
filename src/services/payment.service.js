const { query, withTransaction } = require('../db/pool');
const env = require('../config/env');
const AppError = require('../errors/AppError');
const pagsmile = require('./pagsmile.service');
const productService = require('./product.service');
const { notificationSchema } = require('../validators/payment.schemas');

// O sandbox da Pagsmile não permite pagar um Pix de verdade. Para demonstrar o fluxo
// completo, fora de produção existe a "simulação" (ver simulatePayment abaixo).
const SIMULATION_ENABLED = env.NODE_ENV !== 'production';

// Limite de e-books por pedido (também é o limite do carrinho).
const MAX_ITEMS_PER_ORDER = 20;

// Converte a linha do banco (snake_case) no formato que a API devolve (camelCase).
// Também escolhe o que expor: a resposta bruta do gateway, por exemplo, fica de fora.
function toPublic(row) {
  return {
    id: row.id,
    status: row.status,
    amountCents: row.amount_cents,
    currency: 'BRL',
    items: row.items,
    pixCode: row.pix_code,
    gatewayChargeId: row.gateway_charge_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Pedidos com os seus e-books numa consulta só.
 * json_agg junta as linhas de payment_items de cada pedido num array JSON
 * ("items"), já no formato que a API devolve. FILTER evita um item "vazio"
 * quando o pedido não tem itens; COALESCE troca o NULL por [].
 */
function selectPayments(where) {
  return `
    SELECT p.*,
           COALESCE(
             json_agg(
               json_build_object(
                 'productId', pr.id,
                 'slug', pr.slug,
                 'title', pr.title,
                 'unitPriceCents', pi.unit_price_cents,
                 'coverTheme', pr.cover_theme,
                 'coverLabel', pr.cover_label
               ) ORDER BY pr.title
             ) FILTER (WHERE pi.product_id IS NOT NULL),
             '[]'
           ) AS items
      FROM payments p
      LEFT JOIN payment_items pi ON pi.payment_id = p.id
      LEFT JOIN products pr ON pr.id = pi.product_id
     WHERE ${where}
     GROUP BY p.id`;
}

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
  const { rows } = await query(selectPayments('p.id = $1 AND p.user_id = $2'), [
    paymentId,
    userId,
  ]);
  if (!rows[0]) throw new AppError('Pagamento não encontrado', 404);
  return toPublic(rows[0]);
}

// Histórico de compras do usuário, mais recentes primeiro.
async function listPaymentsForUser(userId) {
  const { rows } = await query(`${selectPayments('p.user_id = $1')} ORDER BY p.created_at DESC`, [
    userId,
  ]);
  return rows.map(toPublic);
}

/**
 * Ids dos e-books que o usuário já comprou (pedido aprovado).
 * Usado para não deixar comprar o mesmo e-book duas vezes.
 */
async function listOwnedProductIds(userId) {
  if (!userId) return [];
  const { rows } = await query(
    `SELECT DISTINCT pi.product_id
       FROM payment_items pi
       JOIN payments p ON p.id = pi.payment_id
      WHERE p.user_id = $1 AND p.status = 'approved'`,
    [userId],
  );
  return rows.map((r) => Number(r.product_id)); // BIGINT chega do pg como texto
}

/**
 * "Minha biblioteca": e-books que o usuário comprou (pagamento aprovado).
 * Se a pessoa comprou o mesmo e-book duas vezes, ele aparece uma vez só (GROUP BY),
 * com a data e o pedido da compra mais recente. Estornados não entram.
 */
async function listLibraryForUser(userId) {
  const { rows } = await query(
    `SELECT pr.slug, pr.title, pr.author, pr.cover_theme, pr.cover_label,
            c.short_name AS category_short_name,
            MAX(p.updated_at) AS purchased_at,
            (ARRAY_AGG(p.id ORDER BY p.updated_at DESC))[1] AS payment_id
       FROM payments p
       JOIN payment_items pi ON pi.payment_id = p.id
       JOIN products pr ON pr.id = pi.product_id
       LEFT JOIN categories c ON c.id = pr.category_id
      WHERE p.user_id = $1 AND p.status = 'approved'
      GROUP BY pr.id, c.id
      ORDER BY purchased_at DESC`,
    [userId],
  );
  return rows;
}

/**
 * Fluxo de criação de um pedido com Pix (um ou vários e-books):
 * 1. Confere se todos os e-books existem e pega os preços DO BANCO (nunca do
 *    navegador, senão alguém poderia mandar "price=0,01").
 * 2. Recusa e-books que o usuário já comprou.
 * 3. Grava o pedido ("pending") e os itens numa transação, ANTES de chamar o
 *    gateway: assim temos um id para mandar como out_trade_no e a tentativa fica
 *    registrada mesmo se o gateway falhar.
 * 4. Chama a Pagsmile com o TOTAL (o CPF vai só para o gateway; não é salvo).
 * 5. Salva o que o gateway devolveu (id da cobrança, status, código Pix).
 * @param {number[]} productIds
 * @param {{ name: string, email: string, cpf: string }} customer
 */
async function createPayment({ userId, productIds, customer }) {
  const ids = [...new Set(productIds.map(Number))]; // remove repetidos
  if (ids.length === 0) throw new AppError('Seu carrinho está vazio.', 400);
  if (ids.length > MAX_ITEMS_PER_ORDER) {
    throw new AppError(`Um pedido pode ter no máximo ${MAX_ITEMS_PER_ORDER} e-books.`, 400);
  }

  const products = await productService.findActiveByIds(ids);
  if (products.length !== ids.length) {
    throw new AppError('Algum e-book do pedido não está mais disponível.', 404);
  }

  const owned = new Set(await listOwnedProductIds(userId));
  const alreadyOwned = products.filter((p) => owned.has(Number(p.id)));
  if (alreadyOwned.length > 0) {
    const titles = alreadyOwned.map((p) => p.title).join(', ');
    throw new AppError(`Você já comprou: ${titles}. Remova do carrinho para continuar.`, 409);
  }

  const totalCents = products.reduce((sum, p) => sum + p.price_cents, 0);

  const paymentId = await withTransaction(async (client) => {
    const { rows } = await client.query(
      'INSERT INTO payments (user_id, amount_cents) VALUES ($1, $2) RETURNING id',
      [userId, totalCents],
    );
    for (const product of products) {
      await client.query(
        `INSERT INTO payment_items (payment_id, product_id, unit_price_cents)
         VALUES ($1, $2, $3)`,
        [rows[0].id, product.id, product.price_cents],
      );
    }
    return rows[0].id;
  });

  const subject =
    products.length === 1
      ? `E-book: ${products[0].title}`
      : `Pedido Dev Nexus: ${products.length} e-books`;

  let charge;
  try {
    charge = await pagsmile.createPixCharge({
      reference: paymentId,
      amountCents: totalCents,
      subject,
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
  MAX_ITEMS_PER_ORDER,
  createPayment,
  getPaymentForUser,
  listPaymentsForUser,
  listOwnedProductIds,
  listLibraryForUser,
  syncPaymentStatus,
  receiveNotification,
  simulatePayment,
};
