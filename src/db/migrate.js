// Executor de migrations em SQL puro.
// Uso: npm run db:migrate
//
// Como funciona:
// 1. Garante que existe a tabela schema_migrations (o "caderno" do que já rodou).
// 2. Lê os arquivos .sql da pasta migrations em ordem alfabética (001, 002...).
// 3. Roda só os que ainda não estão no caderno, cada um dentro de uma transação:
//    se der erro no meio, nada daquele arquivo fica pela metade no banco.
const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('./pool');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  const { rows } = await pool.query('SELECT name FROM schema_migrations');
  const applied = new Set(rows.map((r) => r.name));

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    if (applied.has(file)) continue;

    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      console.log(`Aplicada: ${file}`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw new Error(`Falha na migration ${file}: ${err.message}`);
    } finally {
      client.release();
    }
  }

  console.log('Migrations em dia.');
}

// Só executa se o arquivo for chamado direto (node src/db/migrate.js).
// Assim os testes podem importar a função migrate() sem rodar nada sozinhos.
if (require.main === module) {
  migrate()
    .catch((err) => {
      console.error(err.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}

module.exports = { migrate };
