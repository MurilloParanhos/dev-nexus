CREATE TABLE users (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          TEXT        NOT NULL,
  email         TEXT        NOT NULL UNIQUE,  -- salvo sempre em minúsculas pela aplicação
  password_hash TEXT        NOT NULL,         -- hash do bcrypt, nunca a senha em texto
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
