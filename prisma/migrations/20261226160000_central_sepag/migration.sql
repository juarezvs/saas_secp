CREATE TABLE eventos_sepag (
  id UUID PRIMARY KEY,
  orgao_id UUID NOT NULL REFERENCES orgaos(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  recesso_id UUID NOT NULL REFERENCES recessos_forenses(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  servidor_id UUID NOT NULL REFERENCES servidores(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  competencia VARCHAR(7) NOT NULL,
  versao INTEGER NOT NULL CHECK (versao > 0),
  estado VARCHAR(20) NOT NULL CHECK (estado IN ('PENDENTE','CONFERIDO','CONFIRMADO','DIVERGENTE','CONCILIADO')),
  resumo VARCHAR(64) NOT NULL,
  lote UUID,
  motivo TEXT,
  memoria JSONB NOT NULL,
  folha JSONB,
  resultado JSONB,
  criado_em TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((estado IN ('CONFIRMADO','DIVERGENTE','CONCILIADO')) = (lote IS NOT NULL AND folha IS NOT NULL))
);
CREATE UNIQUE INDEX sepag_versao ON eventos_sepag(recesso_id, servidor_id, competencia, versao);
CREATE INDEX eventos_sepag_lote_idx ON eventos_sepag(lote);
