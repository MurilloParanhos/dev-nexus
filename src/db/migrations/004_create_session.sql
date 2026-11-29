-- Tabela usada pelo connect-pg-simple para guardar as sessões de login.
-- Estrutura baseada no arquivo table.sql que vem no próprio pacote.
CREATE TABLE "session" (
  "sid"    VARCHAR      NOT NULL COLLATE "default" PRIMARY KEY,  -- id da sessão (vai no cookie)
  "sess"   JSON         NOT NULL,                                -- dados da sessão (ex.: usuário logado)
  "expire" TIMESTAMP(6) NOT NULL                                 -- quando a sessão expira
);

-- O pacote apaga sessões vencidas periodicamente; o índice deixa isso rápido.
CREATE INDEX "IDX_session_expire" ON "session" ("expire");
