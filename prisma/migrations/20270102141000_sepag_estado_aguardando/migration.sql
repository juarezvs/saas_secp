-- Cancelar a conferência registra um novo evento sem lote.
-- A restrição que vincula estado, lote e folha permanece inalterada.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE "eventos_sepag"
  DROP CONSTRAINT "eventos_sepag_estado_check",
  ADD CONSTRAINT "eventos_sepag_estado_check"
    CHECK ("estado" IN ('AGUARDANDO', 'PENDENTE', 'CONFERIDO', 'CONFIRMADO', 'DIVERGENTE', 'CONCILIADO'));
COMMIT;
