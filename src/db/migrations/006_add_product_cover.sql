-- Aparência da capa de cada e-book na vitrine.
-- cover_theme: nome do tema de cores (vira a classe CSS "cover--<tema>")
-- cover_label: texto curto exibido em destaque na capa (ex.: "JS", "SQL")
ALTER TABLE products
  ADD COLUMN cover_theme TEXT NOT NULL DEFAULT 'default',
  ADD COLUMN cover_label TEXT;
