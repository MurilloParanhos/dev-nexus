// Páginas HTML da loja: vitrine, checkout, tela do pagamento e histórico.
const { z } = require('zod');
const QRCode = require('qrcode');
const AppError = require('../errors/AppError');
const productService = require('../services/product.service');
const paymentService = require('../services/payment.service');
const { formatCpf } = require('../utils/cpf');
const {
  createPaymentSchema,
  paymentIdSchema,
  simulateSchema,
} = require('../validators/payment.schemas');

// CPF de teste publicado pela Pagsmile para o sandbox. Fora de produção o campo
// já vem preenchido com ele, para facilitar a demonstração.
const SANDBOX_TEST_CPF = '110.323.418-82';

function parsePaymentId(id) {
  const parsed = paymentIdSchema.safeParse(id);
  if (!parsed.success) throw new AppError('Pagamento não encontrado', 404);
  return parsed.data;
}

async function home(req, res) {
  // ?q=texto vem da barra de busca. Se vier repetido (?q=a&q=b), o Express entrega
  // um array; por isso conferimos o tipo. Limitamos o tamanho para evitar abuso.
  const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const products = await productService.listActive({ search });

  res.locals.searchQuery = search; // mantém o texto na barra de busca do cabeçalho
  res.render('index', { title: search ? `Busca: ${search}` : 'E-books', products, search });
}

function renderCheckout(res, product, { status = 200, error = null, errors = {}, values = {} } = {}) {
  return res.status(status).render('checkout', {
    title: 'Finalizar compra',
    product,
    error,
    errors,
    values,
  });
}

async function showCheckout(req, res) {
  const product = await productService.findActiveBySlug(req.params.slug);
  if (!product) throw new AppError('E-book não encontrado', 404);
  const values = { cpf: paymentService.SIMULATION_ENABLED ? SANDBOX_TEST_CPF : '' };
  return renderCheckout(res, product, { values });
}

// Recebe o formulário do checkout, cria o Pix e leva para a tela do pagamento.
async function createPayment(req, res) {
  const parsed = createPaymentSchema.safeParse(req.body);

  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    if (fieldErrors.productId) throw new AppError('Produto inválido', 400);
    // Só o CPF está errado: volta para o checkout mostrando o erro no campo.
    const product = await productService.findActiveById(req.body.productId);
    if (!product) throw new AppError('E-book não encontrado', 404);
    return renderCheckout(res, product, {
      status: 400,
      errors: { cpf: fieldErrors.cpf[0] },
      values: { cpf: req.body.cpf },
    });
  }

  const { productId, cpf } = parsed.data;
  try {
    const payment = await paymentService.createPayment({
      userId: req.session.user.id,
      productId,
      customer: { name: req.session.user.name, email: req.session.user.email, cpf },
    });
    // Padrão POST -> redirect -> GET: se a pessoa apertar F5 na tela do Pix,
    // o navegador recarrega a página (GET), e não reenvia o formulário criando outro pagamento.
    return res.redirect(`/pagamentos/${payment.id}`);
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    // Erro conhecido (ex.: gateway fora do ar, CPF recusado): volta para o checkout com a mensagem.
    const product = await productService.findActiveById(productId);
    if (!product) throw err;
    return renderCheckout(res, product, {
      status: err.statusCode,
      error: err.message,
      values: { cpf: formatCpf(cpf) },
    });
  }
}

async function renderPayment(req, res, payment, { status = 200, error = null } = {}) {
  // Geramos a imagem do QR Code aqui no servidor a partir do código Pix (qr_code)
  // e mandamos embutida na página como "data URL" (a imagem vira um texto base64).
  const qrCodeDataUrl =
    payment.status === 'pending' && payment.pixCode
      ? await QRCode.toDataURL(payment.pixCode, { width: 260, margin: 1 })
      : null;

  return res.status(status).render('payment', {
    title: 'Pagamento Pix',
    payment,
    qrCodeDataUrl,
    error,
    synced: req.query.consultado === '1',
  });
}

async function showPayment(req, res) {
  const payment = await paymentService.getPaymentForUser(
    parsePaymentId(req.params.id),
    req.session.user.id,
  );
  return renderPayment(req, res, payment);
}

// Executa uma ação sobre o pagamento e volta para a tela dele.
// Em erro conhecido (gateway fora do ar, pagamento já finalizado...), mostra a tela com o aviso.
async function runPaymentAction(req, res, action, redirectSuffix = '') {
  const paymentId = parsePaymentId(req.params.id);
  try {
    await action(paymentId);
    return res.redirect(`/pagamentos/${paymentId}${redirectSuffix}`);
  } catch (err) {
    if (!(err instanceof AppError) || err.statusCode === 404) throw err;
    const payment = await paymentService.getPaymentForUser(paymentId, req.session.user.id);
    return renderPayment(req, res, payment, { status: err.statusCode, error: err.message });
  }
}

// Botão "Consultar status": pergunta à Pagsmile (POST /trade/query).
async function syncPayment(req, res) {
  return runPaymentAction(
    req,
    res,
    (paymentId) => paymentService.syncPaymentStatus({ paymentId, userId: req.session.user.id }),
    '?consultado=1',
  );
}

// Botões "Simular pagamento" / "Simular recusa" (somente fora de produção).
async function simulatePayment(req, res) {
  const parsed = simulateSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError('Ação inválida', 400);
  return runPaymentAction(req, res, (paymentId) =>
    paymentService.simulatePayment({
      paymentId,
      userId: req.session.user.id,
      action: parsed.data.action,
    }),
  );
}

async function myOrders(req, res) {
  const payments = await paymentService.listPaymentsForUser(req.session.user.id);
  res.render('orders', { title: 'Meus pedidos', payments });
}

module.exports = {
  home,
  showCheckout,
  createPayment,
  showPayment,
  syncPayment,
  simulatePayment,
  myOrders,
};
