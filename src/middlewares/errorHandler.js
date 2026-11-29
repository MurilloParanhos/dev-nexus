// Tratamento de erros centralizado.
// No Express 5, qualquer erro lançado (throw) dentro de uma rota, inclusive async,
// chega automaticamente aqui. Assim as rotas não precisam de try/catch para tudo.
const AppError = require('../errors/AppError');

// Nenhuma rota respondeu: gera um 404 e deixa o errorHandler formatar.
function notFound(req, res, next) {
  const isApi = req.originalUrl.startsWith('/api/');
  next(new AppError(isApi ? 'Rota não encontrada' : 'Página não encontrada', 404));
}

/**
 * Converte erros conhecidos de bibliotecas em AppError com mensagem amigável.
 * Ex.: o express.json() lança erros com "type" quando o corpo é inválido.
 * Devolve null para erros realmente inesperados (bugs) → viram 500.
 */
function toAppError(err) {
  if (err instanceof AppError) return err;
  if (err.type === 'entity.parse.failed') return new AppError('JSON inválido no corpo da requisição', 400);
  if (err.type === 'entity.too.large') return new AppError('O corpo da requisição é grande demais', 413);
  // Outros erros 4xx de bibliotecas que marcam a mensagem como segura para exibir.
  if (err.expose && err.status >= 400 && err.status < 500) return new AppError(err.message, err.status);
  return null;
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const known = toAppError(err);
  const status = known ? known.statusCode : 500;
  const message = known ? known.message : 'Ocorreu um erro inesperado. Tente novamente.';

  // Erro inesperado: loga tudo (com o id da requisição) para investigar, mas mostra
  // ao usuário só uma mensagem genérica — detalhes internos podem expor informações sensíveis.
  if (!known) {
    console.error(`[erro] ${req.id} ${req.method} ${req.originalUrl}`, err);
  }

  // Se a resposta já começou a ser enviada, não dá mais para trocar; delega ao Express.
  if (res.headersSent) return next(err);

  // Em erros 500 devolvemos o id da requisição: o usuário pode informá-lo ao suporte
  // e achamos o erro exato no log.
  const requestId = status >= 500 ? req.id : undefined;

  if (req.originalUrl.startsWith('/api/')) {
    return res.status(status).json({ error: message, ...(requestId && { requestId }) });
  }
  return res.status(status).render('error', { title: 'Erro', status, message, requestId });
}

module.exports = { notFound, errorHandler };
