// API REST em JSON: /api/payments
const { z } = require('zod');
const AppError = require('../errors/AppError');
const paymentService = require('../services/payment.service');
const {
  createPaymentSchema,
  paymentIdSchema,
  simulateSchema,
} = require('../validators/payment.schemas');

function invalid(res, zodError) {
  return res.status(400).json({
    error: 'Dados inválidos',
    details: z.flattenError(zodError).fieldErrors,
  });
}

function parsePaymentId(id) {
  const parsed = paymentIdSchema.safeParse(id);
  if (!parsed.success) throw new AppError('Pagamento não encontrado', 404);
  return parsed.data;
}

// GET /api/payments — histórico do usuário logado
async function list(req, res) {
  const payments = await paymentService.listPaymentsForUser(req.session.user.id);
  return res.json(payments);
}

// POST /api/payments  body: { "productIds": [1, 5], "cpf": "110.323.418-82" }
// Cria um pedido com um ou mais e-books e um único Pix com o total.
// Nome e e-mail do cliente vêm do usuário logado.
async function create(req, res) {
  const parsed = createPaymentSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);

  const { user } = req.session;
  const payment = await paymentService.createPayment({
    userId: user.id,
    productIds: parsed.data.productIds,
    customer: { name: user.name, email: user.email, cpf: parsed.data.cpf },
  });

  // 201 Created + cabeçalho Location apontando para o recurso criado (convenção REST)
  return res.status(201).location(`/api/payments/${payment.id}`).json(payment);
}

// GET /api/payments/:id — lê do nosso banco (fonte da verdade, atualizada por webhook)
async function show(req, res) {
  const payment = await paymentService.getPaymentForUser(
    parsePaymentId(req.params.id),
    req.session.user.id,
  );
  return res.json(payment);
}

// POST /api/payments/:id/sync — consulta o status na Pagsmile e atualiza o banco
async function sync(req, res) {
  const payment = await paymentService.syncPaymentStatus({
    paymentId: parsePaymentId(req.params.id),
    userId: req.session.user.id,
  });
  return res.json(payment);
}

// POST /api/payments/:id/simulate  body: { "action": "approve" | "decline" } (fora de produção)
async function simulate(req, res) {
  const parsed = simulateSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);

  const payment = await paymentService.simulatePayment({
    paymentId: parsePaymentId(req.params.id),
    userId: req.session.user.id,
    action: parsed.data.action,
  });
  return res.json(payment);
}

module.exports = { list, create, show, sync, simulate };
