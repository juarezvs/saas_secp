ALTER TABLE "recessos_convocacoes" ADD COLUMN "limite_diario_minutos" INTEGER NOT NULL DEFAULT 420
  CHECK ("limite_diario_minutos" BETWEEN 1 AND 1439);
ALTER TABLE "recessos_convocados" ADD COLUMN "chefia_id" UUID REFERENCES "servidores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "recessos_convocados_chefia_id_idx" ON "recessos_convocados"("chefia_id");
