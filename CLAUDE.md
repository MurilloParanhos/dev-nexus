# Contexto do projeto — Dev Nexus (projeto de portfólio)

Projeto pessoal de **portfólio Full Stack Júnior**: loja de e-books com pagamento via Pix.
O autor precisa **entender e explicar todo o código** em entrevistas técnicas.
- **Não mencionar** empresas, vagas ou processos seletivos em nenhum arquivo, commit ou texto: é um projeto pessoal.

## Forma de trabalho
- Trabalhar **por etapas**. Em cada uma: explicar o que vai ser feito e por quê, executar, e **esperar a confirmação** do usuário antes de passar para a próxima.
- Explicações em português, didáticas (nível júnior), com o "porquê" das decisões.
- Sistema do usuário: **Windows** → comandos de terminal compatíveis com **PowerShell**.
- Manter `docs/USO-DE-IA.md` atualizado a cada etapa (ferramenta, etapa, o que foi gerado, finalidade, como o usuário revisou/testou).

## Regras de Git (obrigatórias)
- **NÃO** fazer commits nem push. O usuário faz todos os commits.
- **Nunca** adicionar "Co-Authored-By" ou qualquer menção ao Claude em commits, código ou comentários.
- Ao final de cada etapa, sugerir uma mensagem de commit curta em português (ex.: `etapa 1: setup do projeto`).

## Projeto
Loja de e-books com pagamento via **Pix**, integrada ao gateway **Pagsmile** em ambiente **SANDBOX** (sem dinheiro real).
- Documentação do gateway: https://docs.pagsmile.com (índice: https://docs.pagsmile.com/llms.txt — qualquer página pode ser lida em Markdown adicionando `.md` ao final da URL).
- **NÃO inventar** endpoints, campos ou formatos da API do gateway. Se não souber, perguntar ao usuário (ele cola o trecho da documentação).

## Gateway Pagsmile — confirmado na documentação e testado no sandbox
- Base URL sandbox: `https://gateway-test.pagsmile.com` (produção: `https://gateway.pagsmile.com`).
- Autenticação: `Authorization: Basic base64(app_id:security_key)` + `Content-Type: application/json`.
- Credenciais **públicas de teste** publicadas na página de Pix da doc (o token Basic decodifica para `app_id:security_key`). A doc pede "use your own app_id… when testing" — usamos as públicas por decisão do usuário, sempre via `.env`.
- Criar Pix: `POST /trade/pay` (NÃO é `/trade/create`, que é a página de checkout hospedada). Campos obrigatórios: `app_id`, `method: "PIX"`, `out_trade_no` (nosso id do pagamento, máx. 64), `notify_url`, `timestamp` (`yyyy-MM-dd HH:mm:ss`), `subject` (máx. 128), `order_amount` (texto em reais, ex.: `"29.90"`), `order_currency: "BRL"`, `buyer_id`, `customer.name`, `customer.identify.type` (`CPF`), `customer.identify.number` (11 dígitos). Opcionais: `content`, `customer.email`, `customer.phone`.
- Resposta de sucesso: `code: "10000"`, `trade_no` (id da Pagsmile), `trade_status: "PROCESSING"`, `qr_code` (Pix copia e cola), `qr_code_img` (PNG base64), `qr_code_url`, `pay_url`, `prepay_id` e `expired: "7200"` (este último não está na doc, apareceu no teste real).
- **Erros vêm com HTTP 200** e `code` ≠ `"10000"` + `sub_code`/`sub_msg` (ex.: `40002 duplicate-out_trade_no`, `30001 invalid-amount`, `90001` com sub_code `71012` CPF inválido).
- Consultar: `POST /trade/query` com `app_id`, `timestamp` e `out_trade_no` ou `trade_no`. Devolve `trade_status` e dados do cliente/pagador.
- Status: `INITIAL`, `PROCESSING`, `SUCCESS`, `EXPIRED`, `CANCEL`, `REFUSED`, `REFUSE_FAILED`, `REFUND_*`, `REFUNDED` (+ status só de cartão). Mapa interno: `INITIAL`/`PROCESSING`→`pending`, `SUCCESS`→`approved`, `EXPIRED`→`expired`, `CANCEL`→`cancelled`, `REFUSED`→`declined`, `REFUNDED`→`refunded`; os demais são registrados em `payment_events` e ignorados.
- Webhook (notify_url): POST JSON com `trade_no`, `out_trade_no`, `trade_status`, `amount`, `method`, `currency`, `app_id`, `timestamp`… Header `Pagsmile-Signature: t=<unix>,v2=<HMAC-SHA256 hex do corpo BRUTO com a SecretKey do painel>`. Responder **HTTP 200 com o texto `success`** (senão há reenvio em 10, 30, 60, 120, 360, 840 min).
- A SecretKey do webhook **não é pública** (vem do painel do lojista): usamos `PAGSMILE_WEBHOOK_SECRET` definido por nós; o teste é feito com webhooks assinados por nós no formato da doc.
- **O sandbox não tem como simular um Pix pago** (nem na doc, nem na página `pay_url`). Decisão do usuário: botão "Simular pagamento/recusa" **só fora de produção**, que monta uma notificação no formato da Pagsmile, assina e processa pelo mesmo caminho do webhook real.
- Toda a comunicação com a Pagsmile fica em `src/services/pagsmile.service.js`. Status interno pago continua `approved` (decisão do usuário). CPF é pedido no checkout e **não é salvo** no banco.
- Webhook local: expor com ngrok e definir `PUBLIC_BASE_URL` no `.env` (o `notify_url` é `${PUBLIC_BASE_URL}/api/webhooks/pagsmile`).

## Identidade visual (atual)
- Logo: `public/img/logo.svg` (fundo claro) e `public/img/logo-dark.svg` (fundo escuro, livro em #3F3F46); favicon = logo. Wordmark "Dev" (#18181B, 700) + "Nexus" (#52525B, 500) em Outfit; em fundo escuro "Dev" branco e "Nexus" #D4D4D8.
- Paleta em variáveis no `:root` do `style.css`: `--color-primary` #52525B, `--color-dark` #18181B, `--color-accent` #D4D4D8, `--color-bg` #FAFAFA, `--color-text-on-primary` #FFF + apoio (`--color-primary-hover` #3F3F46, `--color-surface`, `--color-soft` #F4F4F5, `--color-border` #E4E4E7, `--color-muted` #71717A). Nunca usar cor fixa nova fora dessas variáveis.
- Fontes: Outfit (títulos/marca, `--font-heading`) e Inter (corpo, `--font-body`).
- Mantidos coloridos por decisão do usuário: capas dos e-books, cores das áreas e cores de status (sucesso/erro/aguardando). Contraste mínimo 4.5:1 verificado.

## Identidade visual — histórico (paleta anterior, substituída)
- Nome da loja: **Dev Nexus** — slogan "Conectando você ao próximo nível". Não usar nome/logo de empresas como marca da loja (citar o gateway Pagsmile só no rodapé/README).
- Referência visual do usuário: paleta verde-escuro + laranja + fundo creme, títulos com serifa, cabeçalho com busca, banner, faixa de benefícios, cards com capa colorida por tema, rodapé verde-escuro.
- Sem recursos falsos: nada de avaliações inventadas, carrinho, newsletter, links mortos; sem logos oficiais de Docker/Node/etc. (capas em gradiente); banner só com CSS. Busca por título/autor é real.
- Postgres do Docker na porta **5433** do host (o usuário tem um PostgreSQL nativo do Windows na 5432).

## Stack
- Node.js + Express, EJS nas views
- PostgreSQL com `pg` e **SQL puro** (sem ORM)
- Docker + Docker Compose
- zod (validação), dotenv, bcrypt, express-session + connect-pg-simple, helmet, express-rate-limit, swagger-ui-express
- jest + supertest (testes)
- Chamadas ao gateway com `fetch` nativo

## Estrutura
```
src/routes        rotas
src/controllers   recebem req/res e chamam services
src/services      regras de negócio; o gateway fica isolado aqui
src/db            conexão + migrations em SQL
src/middlewares   middlewares (erros, auth, etc.)
src/views         templates EJS
tests/            testes automatizados
```

## Requisitos obrigatórios
**Front:** interface responsiva, formulário para iniciar a transação, tela de status do pagamento, mensagens de erro claras.

**Back:** API REST em JSON (ex.: `POST /api/payments`, `GET /api/payments/:id`), integração com o gateway, criar e consultar pagamentos, persistência no Postgres, validação dos dados recebidos, tratamento de erros centralizado, credenciais só no `.env` (com `.env.example` no repositório, sem segredos reais). `.gitignore` deve ignorar `.env` e `node_modules`.

## Diferenciais (depois do obrigatório funcionando)
Login de usuários, histórico de compras, webhook do gateway atualizando o status, testes automatizados (simulando o gateway), Docker Compose subindo app + banco, boas práticas de segurança, Swagger em `/api-docs`, GitHub Actions rodando os testes, deploy (opcional).

## Ordem das etapas
1. Setup: package.json, dependências, docker-compose com Postgres, .env.example, servidor Express básico.
2. Banco: migrations (users, products, payments) + seed de e-books.
3. Login e cadastro.
4. Vitrine → checkout → criar Pix no gateway → tela com QR Code e status.
5. Consulta de status + webhook + histórico.
6. Tratamento de erros, validação e segurança.
7. Testes, Swagger, Docker completo, GitHub Actions.
8. README final.

## README final (obrigatório conter)
Nome e descrição, objetivo, tecnologias, como rodar localmente, variáveis de ambiente, gateway escolhido, explicação da integração, principais funcionalidades, uso de IA (a partir de `docs/USO-DE-IA.md`), link do deploy (se houver).

## Progresso
- [x] Etapa 1 — Setup
- [x] Etapa 2 — Banco
- [x] Etapa 3 — Login e cadastro
- [x] Etapa 4 — Vitrine/checkout/Pix
- [x] Integração com a Pagsmile (sandbox)
- [x] Áreas (categorias): tabela `categories` (1:N com `products`), página `/areas/:slug`, menu de áreas, 7 áreas (Desenvolvimento Web, Back-end, IA, Redes, Cibersegurança, Dados, DevOps e Cloud) e 20 e-books no seed
- [x] Layout novo: faixa de aviso (cookie `announcement_closed`, texto em `ANNOUNCEMENT` no `src/app.js`), cabeçalho com menu da conta (iniciais), menu lateral (`partials/sidebar.ejs`, `public/js/layout.js`), selo de área (`categories.badge`), boas-vindas e `/minha-biblioteca`
- [x] Carrinho: sessão (`req.session.cart`, só ids; mantido no login), `/carrinho`, pagamento exige login; pedido N:N via `payment_items` (`payments.product_id` não existe mais); API `POST /api/payments` recebe `{ productIds, cpf }`; e-book já comprado não entra no carrinho. Ids de produto têm "buracos" (o upsert do seed consome a sequência) — nunca assumir ids fixos.
- [x] Etapa 5 — Status, webhook, histórico
- [x] Visual Dev Nexus (entre a 5 e a 6) — fontes do Google Fonts: a CSP libera fonts.googleapis.com e fonts.gstatic.com, e `img-src data:` (QR Code)
- [x] Nova identidade visual: logo SVG com `</>`, paleta preto/prata (variáveis `--color-*`), fontes Outfit + Inter
- [x] Etapa 6 — Erros, validação, segurança (rate limit desligado com NODE_ENV=test; Swagger na Etapa 7 vai precisar de CSP própria em /api-docs)
- [ ] Etapa 7 — Testes, Swagger, Docker, CI
- [ ] Etapa 8 — README
