-- Áreas (categorias) da loja: Desenvolvimento, IA, Redes, Cibersegurança...
-- Relação 1:N: uma área tem vários e-books; cada e-book pertence a uma área.
CREATE TABLE categories (
  id          BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug        TEXT        NOT NULL UNIQUE,         -- usado na URL: /areas/ciberseguranca
  name        TEXT        NOT NULL,                -- "Inteligência Artificial"
  short_name  TEXT        NOT NULL,                -- etiqueta curta no card: "IA"
  description TEXT        NOT NULL,
  icon        TEXT        NOT NULL DEFAULT 'book', -- nome do ícone desenhado na view
  sort_order  INTEGER     NOT NULL DEFAULT 0,      -- ordem de exibição no menu
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A coluna nasce opcional porque os e-books que já existem ainda não têm área;
-- o seed preenche. ON DELETE RESTRICT: o banco impede apagar uma área que ainda
-- tem e-books (evita produtos "órfãos").
ALTER TABLE products
  ADD COLUMN category_id BIGINT REFERENCES categories(id) ON DELETE RESTRICT;

-- Acelera a listagem "e-books desta área".
CREATE INDEX idx_products_category ON products (category_id);
