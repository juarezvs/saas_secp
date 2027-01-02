CREATE TABLE "recessos_usos_saldo" (
  "id" UUID PRIMARY KEY,
  "homologacao_id" UUID NOT NULL REFERENCES "recessos_homologacoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "apuracao_id" UUID NOT NULL UNIQUE REFERENCES "apuracoes_diarias"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "usuario_id" UUID NOT NULL REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "minutos" INTEGER NOT NULL,
  "autorizados" INTEGER NOT NULL,
  "motivo" VARCHAR(500) NOT NULL,
  "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizado_em" TIMESTAMP(3) NOT NULL,
  CHECK ("autorizados" BETWEEN 1 AND 359 AND "minutos" BETWEEN 0 AND "autorizados")
);
CREATE INDEX "recessos_usos_saldo_homologacao_id_idx" ON "recessos_usos_saldo"("homologacao_id");
