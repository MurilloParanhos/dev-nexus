const { Router } = require('express');
const shopController = require('../controllers/shop.controller');
const requireAuth = require('../middlewares/requireAuth');
const { paymentLimiter } = require('../config/security');

const router = Router();

router.get('/', shopController.home);

// Comprar exige login: o pagamento fica ligado ao usuário (histórico de compras).
router.get('/checkout/:slug', requireAuth, shopController.showCheckout);
router.post('/pagamentos', requireAuth, paymentLimiter, shopController.createPayment);
router.get('/pagamentos/:id', requireAuth, shopController.showPayment);
router.post('/pagamentos/:id/consultar', requireAuth, paymentLimiter, shopController.syncPayment);
router.post('/pagamentos/:id/simular', requireAuth, paymentLimiter, shopController.simulatePayment);
router.get('/meus-pedidos', requireAuth, shopController.myOrders);

module.exports = router;
