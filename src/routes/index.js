const { Router } = require('express');
const authRoutes = require('./auth.routes');
const shopRoutes = require('./shop.routes');
const cartRoutes = require('./cart.routes');
const paymentsApiRoutes = require('./api/payments.routes');
const webhooksApiRoutes = require('./api/webhooks.routes');

const router = Router();

// Rota de saúde: útil para saber se o servidor está no ar (Docker, deploy, CI)
router.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// API REST (JSON)
router.use('/api/payments', paymentsApiRoutes);
router.use('/api/webhooks', webhooksApiRoutes);

// Páginas (HTML)
router.use(authRoutes);
router.use(shopRoutes);
router.use(cartRoutes);

module.exports = router;
