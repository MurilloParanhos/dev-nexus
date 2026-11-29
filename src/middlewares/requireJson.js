// Exige "Content-Type: application/json" nos POST/PUT/PATCH da API.
//
// Por que isso protege contra CSRF na API: um formulário HTML de outro site só
// consegue enviar urlencoded, multipart ou text/plain. Para mandar JSON entre sites
// diferentes, o navegador precisa pedir permissão antes (CORS "preflight"), e a nossa
// API não concede essa permissão a nenhum outro site. Então um POST JSON só pode vir
// da nossa própria página ou de um cliente que não é navegador (curl, Postman, Swagger)
// — e esses não têm o cookie da vítima.
const AppError = require('../errors/AppError');

const METHODS_WITH_BODY = ['POST', 'PUT', 'PATCH'];

function requireJson(req, res, next) {
  if (METHODS_WITH_BODY.includes(req.method) && !req.is('application/json')) {
    return next(new AppError('Envie o corpo em JSON (Content-Type: application/json)', 415));
  }
  return next();
}

module.exports = requireJson;
