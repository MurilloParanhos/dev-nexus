const env = require('./config/env');
const app = require('./app');
const { pool } = require('./db/pool');

const server = app.listen(env.PORT, () => {
  console.log(`Servidor rodando em http://localhost:${env.PORT}`);
});

// Desligamento gracioso: ao receber o sinal para parar (Ctrl+C ou "docker stop"),
// para de aceitar conexões novas, termina as requisições em andamento e fecha
// as conexões com o banco, em vez de cortar tudo no meio.
function shutdown(signal) {
  console.log(`${signal} recebido, encerrando...`);
  server.close(() => {
    pool.end().finally(() => process.exit(0));
  });
  // Se algo travar, força a saída depois de 10 segundos.
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
