// Proteção contra CSRF (Cross-Site Request Forgery) nos formulários HTML.
//
// O ataque: um site malicioso tem um formulário escondido que envia um POST para
// a nossa loja. Como o navegador da vítima está logado, a requisição iria com o
// cookie de sessão — e a loja acharia que foi a própria pessoa.
//
// A defesa ("synchronizer token"): cada sessão recebe um token aleatório secreto.
// Nossos formulários incluem esse token num campo escondido (_csrf). O site
// malicioso não consegue ler nossas páginas, então não sabe o token; o POST dele
// chega sem o token certo e é recusado.
//
// A API JSON (/api/...) é protegida de outra forma: ver requireJson.js.
// O cookie sameSite=lax (config/session.js) é uma segunda camada.
const crypto = require('node:crypto');
const AppError = require('../errors/AppError');

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

function csrfProtection(req, res, next) {
  if (req.originalUrl.startsWith('/api/')) return next();

  // As views chamam csrfToken() só onde há formulário. O token é criado na primeira
  // vez que for necessário — assim não criamos sessão para quem só está navegando.
  res.locals.csrfToken = () => {
    if (!req.session.csrfToken) {
      req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    }
    return req.session.csrfToken;
  };

  if (SAFE_METHODS.includes(req.method)) return next();

  const expected = req.session.csrfToken || '';
  const received = String((req.body && req.body._csrf) || req.get('X-CSRF-Token') || '');

  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  const valid = b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);

  if (!valid) {
    return next(
      new AppError('Sua sessão expirou ou o formulário é inválido. Recarregue a página e tente de novo.', 403),
    );
  }
  return next();
}

module.exports = csrfProtection;
