const { Router } = require('express');
const cartController = require('../controllers/cart.controller');
const requireAuth = require('../middlewares/requireAuth');
const { paymentLimiter } = require('../config/security');

const router = Router();

// Ver e montar o carrinho: liberado para todos (inclusive sem login).
router.get('/carrinho', cartController.show);
router.post('/carrinho/itens', cartController.addItem);
router.post('/carrinho/itens/:productId/remover', cartController.removeItem);
router.get('/carrinho/entrar', cartController.goToLogin);

// Pagar: exige login.
router.post('/carrinho/finalizar', requireAuth, paymentLimiter, cartController.checkout);

module.exports = router;
