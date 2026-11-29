const bcrypt = require('bcrypt');
const { query } = require('../db/pool');
const AppError = require('../errors/AppError');

// Custo do bcrypt: quanto maior, mais lento para gerar o hash
// (e mais lento para um atacante testar senhas). 10 é o padrão recomendado.
const SALT_ROUNDS = 10;

// Hash de uma senha qualquer, usado quando o e-mail não existe (ver login abaixo).
const DUMMY_HASH = bcrypt.hashSync('senha-falsa-para-tempo-constante', SALT_ROUNDS);

// Código de erro do Postgres para violação de UNIQUE (e-mail repetido).
const PG_UNIQUE_VIOLATION = '23505';

async function register({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  try {
    const { rows } = await query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email`,
      [name, email, passwordHash],
    );
    return rows[0];
  } catch (err) {
    // Deixamos o banco garantir a unicidade (UNIQUE na coluna) em vez de fazer
    // um SELECT antes: assim não há brecha se duas pessoas se cadastrarem ao mesmo tempo.
    if (err.code === PG_UNIQUE_VIOLATION) {
      throw new AppError('Este e-mail já está cadastrado', 409);
    }
    throw err;
  }
}

async function login({ email, password }) {
  const { rows } = await query(
    'SELECT id, name, email, password_hash FROM users WHERE email = $1',
    [email],
  );
  const user = rows[0];

  // Mesmo se o usuário não existir, rodamos o bcrypt.compare. Assim a resposta
  // demora o mesmo tempo nos dois casos e ninguém descobre quais e-mails existem
  // medindo o tempo de resposta.
  const passwordOk = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

  if (!user || !passwordOk) {
    // Mensagem genérica de propósito: não revela se o erro foi o e-mail ou a senha.
    throw new AppError('E-mail ou senha inválidos', 401);
  }

  return { id: user.id, name: user.name, email: user.email };
}

module.exports = { register, login };
