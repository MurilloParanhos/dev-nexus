-- Troca de gateway (Pagsmile): além da criação e dos webhooks, um evento pode vir de
-- uma consulta de status feita por nós no gateway (POST /trade/query).
-- 'simulation' continua permitido para não invalidar eventos antigos já gravados.
ALTER TABLE payment_events DROP CONSTRAINT payment_events_source_check;

ALTER TABLE payment_events
  ADD CONSTRAINT payment_events_source_check
  CHECK (source IN ('gateway_create', 'simulation', 'webhook', 'status_query'));
