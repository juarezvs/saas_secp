# Modelagem Face/Mobile

Os modelos estão no schema principal. Migração exclusivamente aditiva, sem seed de habilitação.
Políticas, perímetros e templates têm versões imutáveis. Revogação usa `revokedAt`.
Eventos armazenam o envelope mínimo assinado e hashes; não armazenam imagem/embedding.
Os FKs RESTRICT preservam a trilha histórica. O vínculo institucional deriva do servidor ativo,
nunca de órgão/matrícula enviados no evento móvel. Coordenadas não são histórico de trajetos.
