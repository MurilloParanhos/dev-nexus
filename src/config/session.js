const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const { pool } = require('../db/pool');
const env = require('./env');

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

// Como funciona a sessão:
// - O navegador recebe um cookie só com o ID da sessão (assinado com SESSION_SECRET,
//   então não dá para forjar).
// - Os dados (ex.: qual usuário está logado) ficam guardados no Postgres, na tabela "session".
module.exports = session({
  store: new PgSession({ pool, tableName: 'session' }),
  name: 'sid',                 // nome do cookie (o padrão "connect.sid" entrega qual lib usamos)
  secret: env.SESSION_SECRET,
  resave: false,               // não regrava a sessão se nada mudou
  saveUninitialized: false,    // não cria sessão para quem só está navegando sem logar
  cookie: {
    httpOnly: true,            // JavaScript da página não consegue ler o cookie (protege contra XSS)
    sameSite: 'lax',           // outros sites não enviam o cookie em POSTs (ajuda contra CSRF)
    secure: env.NODE_ENV === 'production', // em produção, cookie só trafega por HTTPS
    maxAge: SEVEN_DAYS_MS,
  },
});
