-- Selo opcional exibido ao lado da área no menu lateral (ex.: "NOVO").
-- NULL = sem selo. Fica no banco para não deixar regra de conteúdo fixa no HTML.
ALTER TABLE categories ADD COLUMN badge TEXT;
