// Carrinho: ver, adicionar, remover e finalizar a compra (gera um Pix com o total).
const { z } = require('zod');
const AppError = require('../errors/AppError');
const cartService = require('../services/cart.service');
const paymentService = require('../services/payment.service');
const safeRedirect = require('../utils/safeRedirect');
const { formatCpf } = require('../utils/cpf');
const { cartItemSchema, checkoutSchema } = require('../validators/payment.schemas');

// CPF de teste publicado pela Pagsmile para o sandbox. Fora de produção o campo
// já vem preenchido com ele, para facilitar a demonstração.
const SANDBOX_TEST_CPF = '110.323.418-82';

async function renderCart(req, res, { status = 200, error = null, errors = {}, values } = {}) {
  const userId = req.session.user?.id;
  const cart = await cartService.getCart(req.session, userId);
  const defaultCpf = userId && paymentService.SIMULATION_ENABLED ? SANDBOX_TEST_CPF : '';

  return res.status(status).render('cart', {
    title: 'Carrinho',
    cart,
    error,
    errors,
    values: values ?? { cpf: defaultCpf },
  });
}

// GET /carrinho
async function show(req, res) {
  return renderCart(req, res);
}

// POST /carrinho/itens  { productId, returnTo }
// Depois de adicionar, volta para a página onde a pessoa estava (vitrine, área, busca).
async function addItem(req, res) {
  const parsed = cartItemSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError('Produto inválido', 400);
  const back = safeRedirect(req.body.returnTo, '/carrinho');

  try {
    const product = await cartService.add(req.session, parsed.data.productId, req.session.user?.id);
    req.session.flash = {
      type: 'success',
      message: `"${product.title}" foi adicionado ao carrinho.`,
      link: { href: '/carrinho', text: 'Ver carrinho' },
    };
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    req.session.flash = { type: 'error', message: err.message };
  }
  return res.redirect(back);
}

// POST /carrinho/itens/:productId/remover
function removeItem(req, res) {
  cartService.remove(req.session, req.params.productId);
  req.session.flash = { type: 'info', message: 'E-book removido do carrinho.' };
  return res.redirect('/carrinho');
}

// GET /carrinho/entrar?modo=cadastro
// Botões "Entrar" / "Criar conta" do carrinho: depois do login ou cadastro,
// a pessoa volta para o carrinho (que é mantido no login, ver auth.controller).
function goToLogin(req, res) {
  if (req.session.user) return res.redirect('/carrinho');
  req.session.returnTo = '/carrinho';
  return res.redirect(req.query.modo === 'cadastro' ? '/cadastro' : '/login');
}

// POST /carrinho/finalizar  { cpf }  — exige login (requireAuth na rota)
async function checkout(req, res) {
  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) {
    return renderCart(req, res, {
      status: 400,
      errors: { cpf: z.flattenError(parsed.error).fieldErrors.cpf?.[0] },
      values: { cpf: req.body.cpf },
    });
  }

  const { user } = req.session;
  try {
    const payment = await paymentService.createPayment({
      userId: user.id,
      productIds: cartService.getIds(req.session),
      customer: { name: user.name, email: user.email, cpf: parsed.data.cpf },
    });
    // Só esvazia o carrinho depois que o Pix foi gerado com sucesso.
    cartService.clear(req.session);
    // POST -> redirect -> GET: F5 na tela do Pix não gera outro pedido.
    return res.redirect(`/pagamentos/${payment.id}`);
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    // Ex.: gateway fora do ar ou e-book já comprado: o carrinho continua como estava.
    return renderCart(req, res, {
      status: err.statusCode,
      error: err.message,
      values: { cpf: formatCpf(parsed.data.cpf) },
    });
  }
}

module.exports = { show, addItem, removeItem, goToLogin, checkout };
