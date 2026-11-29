CREATE TABLE payments (
  -- UUID em vez de número sequencial: o id aparece na URL (/api/payments/:id)
  -- e não deve ser fácil de adivinhar.
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           BIGINT      NOT NULL REFERENCES users(id),
  product_id        BIGINT      NOT NULL REFERENCES products(id),

  -- Valor copiado do produto no momento da compra: se o preço mudar depois,
  -- o histórico continua mostrando quanto a pessoa pagou.
  amount_cents      INTEGER     NOT NULL CHECK (amount_cents > 0),

  status            TEXT        NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'approved', 'declined', 'failed',
                                      'cancelled', 'expired', 'refunded')),

  -- Dados vindos do gateway (preenchidos depois que a cobrança é criada lá)
  gateway_charge_id TEXT        UNIQUE,
  pix_code          TEXT,
  gateway_response  JSONB,      -- resposta bruta do gateway, útil para auditoria

  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Acelera o histórico de compras ("pagamentos do usuário X, mais recentes primeiro")
CREATE INDEX idx_payments_user_created ON payments (user_id, created_at DESC);
