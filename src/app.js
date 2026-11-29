const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');
const env = require('./config/env');
const sessionMiddleware = require('./config/session');
const { helmetMiddleware } = require('./config/security');
const csrfProtection = require('./middlewares/csrf');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middlewares/errorHandler');
const { formatBRL, statusLabel } = require('./utils/format');

const app = express();

// Atrás de um proxy (Render, Railway, Nginx...), o IP do usuário chega no cabeçalho
// X-Forwarded-For. Com trust proxy, o Express usa esse IP (necessário para o rate limit
// e para o cookie "secure" funcionar em HTTPS). Só ligue se houver proxy de verdade.
app.set('trust proxy', env.TRUST_PROXY ? 1 : false);

// Views EJS
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Funções disponíveis em todas as views
app.locals.formatBRL = formatBRL;
app.locals.statusLabel = statusLabel;
// Mostra os botões "Simular pagamento/recusa" só fora de produção
app.locals.paymentSimulationEnabled = env.NODE_ENV !== 'production';

// 1) Identificador único por requisição + valores padrão das views.
//    Os padrões ficam aqui no início porque um erro pode acontecer antes da sessão
//    ser carregada (ex.: JSON inválido), e a página de erro também usa o cabeçalho.
app.use((req, res, next) => {
  req.id = crypto.randomUUID();
  res.set('X-Request-Id', req.id);
  res.locals.currentUser = null;
  res.locals.searchQuery = '';
  res.locals.csrfToken = () => '';
  next();
});

// 2) Cabeçalhos de segurança (CSP, anti-clickjacking etc.)
app.use(helmetMiddleware);

// 3) Arquivos estáticos (CSS, JS do navegador, favicon) da pasta public/
app.use(express.static(path.join(__dirname, '..', 'public')));

// 4) Lê o corpo das requisições, com limite de tamanho (evita corpos gigantes
//    consumindo memória). O "verify" guarda também o corpo bruto (bytes originais),
//    necessário para conferir a assinatura HMAC dos webhooks.
app.use(
  express.json({
    limit: '100kb',
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  }),
);
app.use(express.urlencoded({ extended: false, limit: '20kb' }));

// 5) Sessão de login (guardada no Postgres)
app.use(sessionMiddleware);

// 6) Usuário logado disponível em todas as views (ex.: no cabeçalho)
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  next();
});

// 7) Proteção CSRF dos formulários HTML
app.use(csrfProtection);

// 8) Rotas
app.use(routes);

// 9) Precisam ficar DEPOIS das rotas: só são alcançados se nada antes respondeu.
app.use(notFound);
app.use(errorHandler);

module.exports = app;
