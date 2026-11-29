// Erro "esperado" da aplicação: algo que o usuário pode corrigir
// (ex.: e-mail já cadastrado). Carrega o status HTTP que deve ser devolvido.
// Erros que não são AppError são tratados como falha interna (500).
class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
  }
}

module.exports = AppError;
