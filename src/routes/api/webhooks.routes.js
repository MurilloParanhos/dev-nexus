const { Router } = require('express');
const webhookController = require('../../controllers/webhook.controller');
const requireJson = require('../../middlewares/requireJson');
const { webhookLimiter } = require('../../config/security');

const router = Router();

// notify_url informado à Pagsmile: ${PUBLIC_BASE_URL}/api/webhooks/pagsmile
// Sem requireAuth: quem chama é o servidor da Pagsmile, não um usuário logado.
// A proteção é a assinatura HMAC (header Pagsmile-Signature), conferida no service.
router.post('/pagsmile', webhookLimiter, requireJson, webhookController.receive);

module.exports = router;
