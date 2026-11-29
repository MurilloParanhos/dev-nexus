// Configurações de segurança: cabeçalhos HTTP (helmet) e limites de requisições.
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const env = require('./env');
const AppError = require('../errors/AppError');

const isProduction = env.NODE_ENV === 'production';

/**
 * helmet = vários cabeçalhos de segurança de uma vez. O mais importante é a CSP
 * (Content Security Policy): uma lista do que o navegador pode carregar na página.
 * Se alguém conseguir injetar um <script> (XSS), o navegador se recusa a executá-lo,
 * porque só aceitamos scripts vindos do nosso próprio domínio ('self').
 */
const helmetMiddleware = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],                                  // só /js/*.js do nosso servidor
      styleSrc: ["'self'", 'https://fonts.googleapis.com'],   // nosso CSS + CSS do Google Fonts
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],       // arquivos das fontes
      imgSrc: ["'self'", 'data:'],                            // data: = imagem do QR Code (base64)
      connectSrc: ["'self'"],                                 // fetch() só para a nossa API (polling)
      formAction: ["'self'"],                                 // formulários só enviam para nós
      frameAncestors: ["'none'"],                             // ninguém pode nos colocar num <iframe> (clickjacking)
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      // Em produção (HTTPS) pede ao navegador para trocar http:// por https://.
      // Em desenvolvimento usamos http://localhost, então desligamos.
      upgradeInsecureRequests: isProduction ? [] : null,
    },
  },
  // HSTS: "use sempre HTTPS neste site". Só faz sentido em produção.
  strictTransportSecurity: isProduction ? { maxAge: 15552000 } : false,
});

/**
 * Cria um limitador de requisições por IP.
 * Ao estourar o limite, gera um AppError 429 que o errorHandler transforma
 * em página ou JSON, como qualquer outro erro.
 */
function createLimiter({ windowMs, limit, message, skipSuccessfulRequests = false }) {
  return rateLimit({
    windowMs,
    limit,
    skipSuccessfulRequests,
    standardHeaders: 'draft-8', // informa o limite nos cabeçalhos RateLimit da resposta
    legacyHeaders: false,
    // Nos testes automatizados fazemos muitas requisições seguidas de propósito.
    skip: () => env.NODE_ENV === 'test',
    handler: (req, res, next) => next(new AppError(message, 429)),
  });
}

// Login e cadastro: contra robôs testando senhas (força bruta).
// skipSuccessfulRequests: só tentativas que FALHARAM contam para o limite.
const authLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  message: 'Muitas tentativas seguidas. Aguarde 15 minutos e tente novamente.',
});

// Criação, consulta e simulação de pagamentos: evita abuso e chamadas em excesso ao gateway.
const paymentLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: 10,
  message: 'Muitas tentativas de pagamento em pouco tempo. Aguarde um minuto e tente novamente.',
});

// Webhooks: limite folgado, só contra inundação de requisições.
const webhookLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: 60,
  message: 'Muitas requisições de webhook. Tente novamente em instantes.',
});

module.exports = { helmetMiddleware, authLimiter, paymentLimiter, webhookLimiter };
