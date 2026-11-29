const { z } = require('zod');
const { onlyDigits, isValidCpf } = require('../utils/cpf');

// CPF: aceita com ou sem pontuação ("110.323.418-82" ou "11032341882"),
// guarda só os dígitos e confere os dígitos verificadores.
const cpf = z
  .string('Informe o CPF')
  .transform(onlyDigits)
  .refine(isValidCpf, 'CPF inválido. Confira os números digitados.');

// O preço NÃO é aceito do cliente: só o id do produto. O valor vem do banco.
// z.coerce converte "2" (texto, vindo de formulário HTML) em 2 (número).
const createPaymentSchema = z.object({
  productId: z.coerce
    .number('Produto inválido')
    .int('Produto inválido')
    .positive('Produto inválido'),
  cpf,
});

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

module.exports = { createPaymentSchema, paymentIdSchema, simulateSchema, notificationSchema };
