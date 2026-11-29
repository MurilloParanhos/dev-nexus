const { z } = require('zod');
const { onlyDigits, isValidCpf } = require('../utils/cpf');

// CPF: aceita com ou sem pontuação ("110.323.418-82" ou "11032341882"),
// guarda só os dígitos e confere os dígitos verificadores.
const cpf = z
  .string('Informe o CPF')
  .transform(onlyDigits)
  .refine(isValidCpf, 'CPF inválido. Confira os números digitados.');

// id de produto vindo de formulário ("2") ou JSON (2): z.coerce converte para número.
const productId = z.coerce
  .number('Produto inválido')
  .int('Produto inválido')
  .positive('Produto inválido');

// API: POST /api/payments  { "productIds": [1, 5], "cpf": "..." }
// O preço NÃO é aceito do cliente: só os ids. Os valores vêm do banco.
const createPaymentSchema = z.object({
  productIds: z
    .array(productId, 'Informe a lista de e-books (productIds)')
    .min(1, 'Informe pelo menos um e-book')
    .max(20, 'No máximo 20 e-books por pedido'),
  cpf,
});

// Página do carrinho: os e-books vêm do carrinho (sessão); o formulário manda só o CPF.
const checkoutSchema = z.object({ cpf });

// Adicionar ao carrinho.
const cartItemSchema = z.object({ productId });

// O id do pagamento é um UUID. Validar antes evita mandar lixo para o banco
// (o Postgres daria erro de tipo ao comparar texto qualquer com uma coluna UUID).
const paymentIdSchema = z.uuid();

// Simulação do ambiente de testes: aprovar ou recusar.
const simulateSchema = z.object({
  action: z.enum(['approve', 'decline'], 'Ação inválida'),
});

// Notificação da Pagsmile: só validamos os campos que usamos.
// Campos extras (user, payer, channel...) são aceitos e guardados no evento.
const notificationSchema = z.looseObject({
  trade_no: z.string().min(1),
  out_trade_no: z.string().min(1),
  trade_status: z.string().min(1),
});

module.exports = {
  createPaymentSchema,
  checkoutSchema,
  cartItemSchema,
  paymentIdSchema,
  simulateSchema,
  notificationSchema,
};
