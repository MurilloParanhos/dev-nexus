// Carrinho de compras guardado na SESSÃO (que fica no Postgres, via connect-pg-simple).
//
// Por que na sessão e não numa tabela:
// - funciona para quem ainda não fez login (a sessão existe mesmo sem usuário);
// - o carrinho é temporário; quando vira pedido, aí sim vai para o banco (payments).
//
// O carrinho guarda SÓ os ids dos e-books. Título e preço são sempre lidos do banco,
// então ninguém consegue alterar o preço mexendo no carrinho.
const AppError = require('../errors/AppError');
const productService = require('./product.service');
const paymentService = require('./payment.service');

const MAX_ITEMS = paymentService.MAX_ITEMS_PER_ORDER;

function getIds(session) {
  return Array.isArray(session.cart) ? session.cart : [];
}

function count(session) {
  return getIds(session).length;
}

/**
 * Adiciona um e-book. E-book é digital: entra uma vez só (sem quantidade).
 * @returns {object} o produto adicionado (para a mensagem de confirmação)
 */
async function add(session, productId, userId) {
  const product = await productService.findActiveById(productId);
  if (!product) throw new AppError('E-book não encontrado.', 404);

  const id = Number(product.id);
  const ids = getIds(session);
  if (ids.includes(id)) return product; // já está no carrinho: nada a fazer

  const owned = await paymentService.listOwnedProductIds(userId);
  if (owned.includes(id)) {
    throw new AppError(`Você já tem "${product.title}" na sua biblioteca.`, 409);
  }
  if (ids.length >= MAX_ITEMS) {
    throw new AppError(`O carrinho aceita no máximo ${MAX_ITEMS} e-books.`, 400);
  }

  session.cart = [...ids, id];
  return product;
}

function remove(session, productId) {
  session.cart = getIds(session).filter((id) => id !== Number(productId));
}

function clear(session) {
  session.cart = [];
}

/**
 * Monta o carrinho para exibir: busca os e-books no banco, calcula o total e
 * limpa o que não pode mais ser comprado (e-book desativado ou já comprado,
 * por exemplo depois que a pessoa fez login).
 * @returns {{ items, totalCents, removed: string[] }}
 */
async function getCart(session, userId) {
  const ids = getIds(session);
  if (ids.length === 0) return { items: [], totalCents: 0, removed: [] };

  const [products, owned] = await Promise.all([
    productService.findActiveByIds(ids),
    paymentService.listOwnedProductIds(userId),
  ]);

  const removed = [];
  const items = products.filter((p) => {
    if (owned.includes(Number(p.id))) {
      removed.push(`"${p.title}" (você já comprou)`);
      return false;
    }
    return true;
  });
  if (products.length < ids.length) removed.push('e-book(s) que não estão mais disponíveis');

  // Se algo saiu, atualiza a sessão para o carrinho ficar consistente.
  if (items.length !== ids.length) session.cart = items.map((p) => Number(p.id));

  const totalCents = items.reduce((sum, p) => sum + p.price_cents, 0);
  return { items, totalCents, removed };
}

module.exports = { MAX_ITEMS, getIds, count, add, remove, clear, getCart };
