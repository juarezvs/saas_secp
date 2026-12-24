-- Novos recessos começam em conferência. Preservar fluxos já oficializados.
ALTER TABLE "recessos_forenses" ADD COLUMN "em_conferencia" BOOLEAN NOT NULL DEFAULT TRUE;
UPDATE "recessos_forenses" r SET "em_conferencia" = FALSE
WHERE r.status IN ('FECHADO', 'CANCELADO')
   OR EXISTS (SELECT 1 FROM "recessos_homologacoes" h WHERE h.recesso_id = r.id);
