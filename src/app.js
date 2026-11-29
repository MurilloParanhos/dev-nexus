const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');
const env = require('./config/env');
const sessionMiddleware = require('./config/session');
const { helmetMiddleware } = require('./config/security');
const csrfProtection = require('./middlewares/csrf');
const routes = require('./routes');
const categoryService = require('./services/category.service');
const { notFound, errorHandler } = require('./middlewares/errorHandler');
const { formatBRL, statusLabel, initials, formatDate } = require('./utils/format');

// Faixa de aviso no topo do site. Ao fechar, o navegador guarda um cookie com este id;
// trocar o id faz um aviso NOVO aparecer de novo para todo mundo.
const ANNOUNCEMENT = {
  id: 'back-end-2026',
  text: 'Novidade: e-books de Back-end com Java, Go e PHP.',
  linkText: 'Ver área',
  href: '/areas/back-end',
};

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
app.locals.initials = initials;
app.locals.formatDate = formatDate;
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
  res.locals.categories = [];
  res.locals.currentCategorySlug = null;
  res.locals.currentPath = req.path; // destaca o item atual no menu lateral
  res.locals.cartCount = 0;
  res.locals.cartIds = [];
  res.locals.ownedIds = [];
  res.locals.flash = null;
  res.locals.currentUrl = '/';
  // O cookie é lido aqui no servidor (e não só no navegador) para a faixa já vir
  // escondida no HTML, sem "piscar" na tela antes de sumir.
  const dismissed = (req.headers.cookie || '').includes(`announcement_closed=${ANNOUNCEMENT.id}`);
  res.locals.announcement = dismissed ? null : ANNOUNCEMENT;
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

// 6) Usuário logado e menu de áreas disponíveis em todas as views (cabeçalho).
//    A API (JSON) não usa o menu, então não consulta as áreas.
app.use(async (req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  res.locals.categories = req.originalUrl.startsWith('/api/')
    ? []
    : await categoryService.listCategories();
  res.locals.currentCategorySlug = null;
  res.locals.cartCount = Array.isArray(req.session.cart) ? req.session.cart.length : 0;
  res.locals.currentUrl = req.originalUrl; // para voltar à mesma página depois de um POST

  // "Flash": mensagem guardada na sessão para aparecer UMA vez, na próxima página
  // (ex.: "adicionado ao carrinho" depois do redirect). Lida e apagada aqui.
  res.locals.flash = req.session.flash || null;
  if (req.session.flash) delete req.session.flash;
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
