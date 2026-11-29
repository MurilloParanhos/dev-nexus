-- Histórico de tudo que aconteceu com cada pagamento (auditoria).
-- Cada mudança de status — vinda da criação no gateway, de uma simulação ou de
-- um webhook — vira uma linha aqui, inclusive as que foram ignoradas.
CREATE TABLE payment_events (
  id         BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  payment_id UUID        NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  source     TEXT        NOT NULL CHECK (source IN ('gateway_create', 'simulation', 'webhook')),
  status     TEXT        NOT NULL,      -- status informado pelo evento
  applied    BOOLEAN     NOT NULL,      -- false = evento ignorado (ex.: transição inválida ou repetida)
  payload    JSONB,                     -- conteúdo bruto recebido
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_payment_events_payment ON payment_events (payment_id, created_at);
