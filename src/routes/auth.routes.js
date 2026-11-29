const { Router } = require('express');
const authController = require('../controllers/auth.controller');
const { authLimiter } = require('../config/security');

const router = Router();

// authLimiter: limita tentativas que falham (contra força bruta de senhas).
router.get('/cadastro', authController.showRegister);
router.post('/cadastro', authLimiter, authController.register);

router.get('/login', authController.showLogin);
router.post('/login', authLimiter, authController.login);

// POST (e não GET) para que outro site não consiga deslogar alguém
// só colocando uma imagem apontando para /logout.
router.post('/logout', authController.logout);

module.exports = router;
