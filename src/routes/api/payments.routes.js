const { Router } = require('express');
const paymentsApi = require('../../controllers/payments.api.controller');
const requireAuth = require('../../middlewares/requireAuth');
const requireJson = require('../../middlewares/requireJson');
const { paymentLimiter } = require('../../config/security');

const router = Router();

// Todas as rotas da API de pagamentos exigem login (responde 401 em JSON se não tiver)
// e corpo em JSON nos POST (proteção contra CSRF, ver requireJson.js).
router.use(requireAuth, requireJson);

router.get('/', paymentsApi.list);
router.post('/', paymentLimiter, paymentsApi.create);
router.get('/:id', paymentsApi.show);
router.post('/:id/sync', paymentLimiter, paymentsApi.sync);
router.post('/:id/simulate', paymentLimiter, paymentsApi.simulate);

module.exports = router;
