const { Pool } = require('pg');
const env = require('../config/env');

// Pool = conjunto de conexões reaproveitáveis com o Postgres.
// Abrir uma conexão nova a cada requisição seria lento; o pool mantém
// algumas abertas e empresta uma para cada consulta.
const pool = new Pool({ connectionString: env.DATABASE_URL });

// Se uma conexão ociosa cair (ex.: banco reiniciou), registra o erro
// em vez de derrubar a aplicação inteira.
pool.on('error', (err) => {
  console.error('Erro inesperado no pool do Postgres:', err.message);
});

// Atalho para consultas simples. Sempre use parâmetros ($1, $2...)
// em vez de concatenar strings: isso evita SQL injection.
function query(text, params) {
  return pool.query(text, params);
}

// Executa várias consultas como uma unidade: ou todas são gravadas (COMMIT),
// ou nenhuma (ROLLBACK). Todas precisam usar o MESMO client da transação.
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTransaction };
