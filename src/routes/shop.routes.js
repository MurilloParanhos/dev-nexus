const { Router } = require('express');
const shopController = require('../controllers/shop.controller');
const requireAuth = require('../middlewares/requireAuth');
const { paymentLimiter } = require('../config/security');

const router = Router();

router.get('/', shopController.home);
router.get('/areas/:slug', shopController.showCategory);

// A compra começa no carrinho (cart.routes.js). Daqui para baixo, tudo exige login:
// o pedido fica ligado ao usuário (histórico de compras e biblioteca).
router.get('/pagamentos/:id', requireAuth, shopController.showPayment);
router.post('/pagamentos/:id/refazer', requireAuth, shopController.reorder);
router.post('/pagamentos/:id/consultar', requireAuth, paymentLimiter, shopController.syncPayment);
router.post('/pagamentos/:id/simular', requireAuth, paymentLimiter, shopController.simulatePayment);
router.get('/minha-biblioteca', requireAuth, shopController.myLibrary);
router.get('/meus-pedidos', requireAuth, shopController.myOrders);

module.exports = router;
