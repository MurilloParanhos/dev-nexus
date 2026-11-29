-- Carrinho: um pedido (payment) pode ter VÁRIOS e-books.
-- Relação N:N entre payments e products, com a tabela intermediária payment_items.
CREATE TABLE payment_items (
  payment_id       UUID    NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  product_id       BIGINT  NOT NULL REFERENCES products(id),
  -- Preço copiado no momento da compra: se o preço do e-book mudar depois,
  -- o pedido continua mostrando quanto foi pago por ele.
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents > 0),
  -- Chave primária composta: o mesmo e-book não aparece duas vezes no mesmo pedido.
  PRIMARY KEY (payment_id, product_id)
);

-- Acelera "quais pedidos têm este e-book?" (usado para saber o que o usuário já comprou).
CREATE INDEX idx_payment_items_product ON payment_items (product_id);

-- Migração dos dados: cada pedido antigo tinha um único e-book em payments.product_id.
INSERT INTO payment_items (payment_id, product_id, unit_price_cents)
SELECT id, product_id, amount_cents FROM payments;

-- Agora os e-books de um pedido ficam só em payment_items.
-- payments.amount_cents passa a ser o TOTAL do pedido.
ALTER TABLE payments DROP COLUMN product_id;
