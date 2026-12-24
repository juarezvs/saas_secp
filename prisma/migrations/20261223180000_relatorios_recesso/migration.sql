-- Permissões exclusivas do recesso. Não atribui perfis a usuários.
INSERT INTO permissoes (id, codigo, recurso, acao, escopo, descricao)
VALUES
  (gen_random_uuid(), 'recesso:folha:seccional', 'recesso', 'folha', 'seccional', 'Consultar a folha de recesso aceita pela SECAD na seccional.'),
  (gen_random_uuid(), 'recesso:relatorio:seccional', 'recesso', 'relatorio', 'seccional', 'Consultar folgas de recesso aceitas pela SECAD.')
ON CONFLICT (codigo) DO NOTHING;

-- Preserva a configuração de um eventual perfil local já existente.
WITH novo AS (
  INSERT INTO perfis (id, codigo, nome, descricao, sistema, ativo, administrativo, excecao, "global", atualizado_em)
  VALUES (gen_random_uuid(), 'SEPAG', 'SEPAG', 'Folha de pagamento do recesso forense', true, true, false, false, false, CURRENT_TIMESTAMP)
  ON CONFLICT (codigo) DO NOTHING
  RETURNING id
)
INSERT INTO perfis_permissoes (id, perfil_id, permissao_id)
SELECT gen_random_uuid(), novo.id, p.id
FROM novo CROSS JOIN permissoes p
WHERE p.codigo='recesso:folha:seccional'
ON CONFLICT (perfil_id, permissao_id) DO NOTHING;

INSERT INTO perfis_permissoes (id, perfil_id, permissao_id)
SELECT gen_random_uuid(), perfil.id, p.id
FROM perfis perfil CROSS JOIN permissoes p
WHERE perfil.codigo='SECAP' AND perfil.sistema AND p.codigo='recesso:relatorio:seccional'
ON CONFLICT (perfil_id, permissao_id) DO NOTHING;
