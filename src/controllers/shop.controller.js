// Páginas HTML da loja: vitrine, áreas, tela do pagamento, biblioteca e histórico.
const QRCode = require('qrcode');
const AppError = require('../errors/AppError');
const productService = require('../services/product.service');
const categoryService = require('../services/category.service');
const paymentService = require('../services/payment.service');
const cartService = require('../services/cart.service');
const { paymentIdSchema, simulateSchema } = require('../validators/payment.schemas');

function parsePaymentId(id) {
  const parsed = paymentIdSchema.safeParse(id);
  if (!parsed.success) throw new AppError('Pagamento não encontrado', 404);
  return parsed.data;
}

// Estado do botão de cada card: "Adicionar", "No carrinho" ou "Na biblioteca".
async function setCardState(req, res) {
  res.locals.cartIds = cartService.getIds(req.session);
  res.locals.ownedIds = await paymentService.listOwnedProductIds(req.session.user?.id);
}

async function home(req, res) {
  // ?q=texto vem da barra de busca. Se vier repetido (?q=a&q=b), o Express entrega
  // um array; por isso conferimos o tipo. Limitamos o tamanho para evitar abuso.
  const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';

  // As consultas não dependem umas das outras: Promise.all roda tudo ao mesmo tempo.
  const [products, areas] = await Promise.all([
    productService.listActive({ search }),
    search ? [] : categoryService.listCategoriesWithCounts(),
    setCardState(req, res),
  ]);

  res.locals.searchQuery = search; // mantém o texto na barra de busca do cabeçalho
  res.render('index', { title: search ? `Busca: ${search}` : 'E-books', products, search, areas });
}

// Página de uma área: /areas/:slug
async function showCategory(req, res) {
  const category = await categoryService.findBySlug(req.params.slug);
  if (!category) throw new AppError('Área não encontrada', 404);

  const [products] = await Promise.all([
    productService.listActive({ categoryId: category.id }),
    setCardState(req, res),
  ]);
  res.locals.currentCategorySlug = category.slug; // destaca a área no menu
  res.render('category', { title: category.name, category, products });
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

// "Colocar no carrinho de novo": para pedidos recusados, expirados ou com falha.
async function reorder(req, res) {
  const userId = req.session.user.id;
  const payment = await paymentService.getPaymentForUser(parsePaymentId(req.params.id), userId);

  let added = 0;
  for (const item of payment.items) {
    try {
      await cartService.add(req.session, item.productId, userId);
      added += 1;
    } catch (err) {
      if (!(err instanceof AppError)) throw err; // ex.: já comprado: só pula
    }
  }
  req.session.flash = added > 0
    ? { type: 'success', message: 'Os e-books do pedido voltaram para o carrinho.' }
    : { type: 'info', message: 'Nenhum e-book desse pedido pôde ser adicionado (talvez você já tenha comprado).' };
  return res.redirect('/carrinho');
}

async function myLibrary(req, res) {
  const books = await paymentService.listLibraryForUser(req.session.user.id);
  res.render('library', { title: 'Minha biblioteca', books });
}

async function myOrders(req, res) {
  const payments = await paymentService.listPaymentsForUser(req.session.user.id);
  res.render('orders', { title: 'Meus pedidos', payments });
}

module.exports = {
  home,
  showCategory,
  showPayment,
  syncPayment,
  simulatePayment,
  reorder,
  myLibrary,
  myOrders,
};
