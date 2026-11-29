CREATE TABLE products (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug        TEXT        NOT NULL UNIQUE,    -- identificador legível para a URL
  title       TEXT        NOT NULL,
  author      TEXT        NOT NULL,
  description TEXT        NOT NULL,
  price_cents INTEGER     NOT NULL CHECK (price_cents > 0),  -- preço em centavos
  active      BOOLEAN     NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
