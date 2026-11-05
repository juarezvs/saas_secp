# Diagnóstico inicial — relógio de Tabatinga

Consulta em 27/10/2026 ao banco de produção, com `default_transaction_read_only=on` e limite de execução por consulta. Não houve alteração de dados, configuração do relógio ou implantação.

## Evidências

- Equipamento ativo: `HENRY-TABATINGA`, Henry Linha ADV, IP `172.19.33.33`.
- Cursor consultado: próximo NSR `7169`; última marcação observada: NSR `7168`, 27/10/2026 às 09:03 no horário informado pelo relógio (`-0500`), armazenada às 14:03 UTC.
- No histórico desse equipamento, existem 11.693 registros brutos vinculados a marcações e 1.409 pendentes. Os totais incluem releituras; não representam quantidades de eventos físicos distintos.
- Das pendências, 977 são registros sem identificação dos tipos 2, 5 e 6; três são tipo 4. Não devem ser tratados automaticamente como batidas de ponto perdidas.
- Restam 429 registros brutos de ponto (tipo 3) pendentes: 410 até novembro de 2025 sem correspondência exata de CPF em servidor cadastrado, e 19 entre 20 e 31/07/2026 com servidor ativo identificado. O motivo das 19 pendências ainda precisa de verificação funcional; não foi executado processamento, pois ele escreve no banco.
- Todos os registros brutos de ponto tipo 3 encontrados desde agosto de 2026 estão vinculados a marcações. Existem registros vinculados cancelados ou ajustados; estar vinculado não garante exibição como marcação válida no espelho.
- Em outubro, foram encontrados 328 registros brutos tipo 3, abrangendo 271 NSRs distintos e 269 marcações distintas. Diferenças podem envolver releitura e vinculação por mesmo instante, e exigem confronto com um caso concreto antes de concluir perda.
- Há oito números ausentes entre NSRs presentes nos registros brutos de outubro. A sequência do relógio também contém eventos administrativos: lacuna entre marcações brutas não comprova falta de batida. Amostra das últimas 100 respostas de integração contém registros tipo 1 que não viram marcação bruta.
- Os logs recentes mostram coletas com criação e processamento bem-sucedidos, intercaladas com respostas sem novos registros. Isso confirma atividade da coleta, sem provar integridade de todo o histórico no relógio.

## Código examinado

- `relogio-ponto-operacoes.service.ts`: lê a partir do cursor, grava a marcação bruta, tenta processar e atualiza o cursor. Resultado funcional sem sucesso pode permanecer pendente enquanto a coleta é registrada como sucesso.
- `processar-marcacao-bruta.service.ts`: resolve servidor e jornada, bloqueia períodos homologados, vincula duplicatas por mesmo instante e descarta a partir do limite diário de seis. Não foram encontrados registros brutos de Tabatinga processados sem marcação vinculada na consulta inicial.
- `henry-protocolo-linha-adv.client.ts`: interpreta respostas RR e avança pelo maior NSR recebido, incluindo registros que não se transformam em ponto.

## Próximo confronto necessário

Obter matrícula, data e horários aproximados de uma marcação presente e uma ausente relatadas pelo mesmo servidor. Comparar identificação, linha original/NSR, registro bruto, marcação vinculada, status, data de referência e apresentação no espelho. Caso o evento não conste no banco, confrontar com a memória/AFD do equipamento. Não atribuir os relatos recentes às pendências históricas sem esse confronto.

SSH para aplicação e banco recusou autenticação. A consulta foi possível pela conexão PostgreSQL configurada localmente, sem expor credenciais. Uma consulta ampla aos payloads de integração atingiu o limite de 20 segundos; a inspeção foi reduzida às últimas 100 respostas.

## Confronto solicitado: AM36903 em 26/10/2026

- Servidor ativo encontrado. Não há marcação nem registro bruto correspondente ao CPF/PIS/matrícula cadastrados nesse dia.
- Releitura direta da memória do relógio, via RR desde o NSR 7146, retornou 20 registros consecutivos até 7165. Nenhuma linha de 26/10 contém o CPF/PIS cadastrado do servidor. O NSR anterior, 7145, consta no banco com data de 24/10; o trecho relido cobre o dia 26 e o início do dia 27.
- O NSR 7161 corresponde ao CPF do servidor: 27/10 às 07:25, fuso -05:00. Está registrado e válido no SECP.
- A ausência de 26/10 continua sem causa individual comprovada. Verificar horário/comprovante da batida e eventual identificação diferente cadastrada no equipamento. A falha abaixo não deve ser atribuída a esse servidor sem evidência adicional.

## Falha de importação comprovada no mesmo equipamento

- O log de 26/10 às 23:47:23 UTC registra a consulta RR a partir de 7159 com payload iniciado por `EV[`. A integração avançou o cursor a 7160 sem gerar registro bruto para 7159.
- A releitura direta retornou o NSR 7159 como registro de ponto tipo 3, em 26/10 às 18:48 (-05:00), com identificação diferente de AM36903. Esse NSR estava ausente das marcações brutas consultadas.
- O transporte da Linha ADV aceitava o primeiro pacote completo recebido sem conferir comando e índice. Também entregava vários pacotes concatenados a um parser destinado a apenas um pacote. Eventos online ou respostas atrasadas podiam ser aceitos como resposta RR, permitindo avanço indevido do cursor.
- Correção local: separar os pacotes completos no fluxo TCP e aguardar o comando e índice solicitados, inclusive na autenticação e em respostas AES. Eventos com outro comando e respostas com outro índice não concluem a consulta.
- Validação: 21 testes aprovados em quatro arquivos (Linha ADV, Lumen, REP Web Server e worker Henry); ESLint dos dois arquivos de código alterados passou. A releitura direta autenticada com a correção retornou os 20 NSRs consecutivos esperados.
- Uma tentativa de releitura atingiu timeout; duas releituras posteriores retornaram os 20 registros. Não foi alterado o cursor do banco nem persistida qualquer marcação durante essas consultas.
- Não houve implantação em produção nem recuperação dos NSRs omitidos. A correção precisa ser implantada no coletor; a recuperação deve usar releitura controlada, deduplicação e processamento normal dos eventos confirmados, preservando o cursor atual.

## Confronto solicitado: SIEL, AM200413, em 24/10/2026

- Cadastro ativo: SIEL BEZERRA DA SILVA, matrícula AM200413.
- Entrada às 07:31 (-05:00), NSR 7136: existe no banco como marcação válida, com data de referência 24/10. O relato de ausência de todas as marcações também requer verificar a apresentação no espelho; a entrada não está ausente do banco.
- Saída às 15:24 (-05:00), NSR 7144: não consta nas marcações brutas nem nas marcações do servidor consultadas.
- Log de integração de 24/10 às 20:23:33.512 UTC: consulta RR com NSR inicial 7144 recebeu dados começando por `EV[0000071443241020261524`. O identificador presente no evento corresponde ao cadastro de SIEL. A integração avançou o próximo NSR a 7145 sem preservar essa batida como marcação bruta.
- Esse caso associa uma batida ausente de um servidor relatado à falha de tratamento dos eventos online já reproduzida e corrigida localmente. O cursor foi avançado antes da preservação do ponto.
- A primeira tentativa adicional de leitura direta desse trecho atingiu timeout. Os logs persistidos já comprovam o recebimento e a omissão do NSR 7144.
- A saída ainda não foi recuperada e a correção não foi implantada em produção.

## Atualização: implantação autorizada em 27/10/2026

Após os diagnósticos acima, o usuário autorizou commit, push e implantação das correções do coletor e da grafia de solicitações. A correção foi publicada no Ubuntu 172.19.5.244 na release `prod_20261027_utf8_henry_e372a01`.

- Base de produção identificada por comparação de hashes: `4b525df`. Os arquivos de aplicação, workers e Prisma correspondiam à release ativa, exceto um arquivo de teste. A publicação contém somente os dois hotfixes sobre essa base, sem incluir os trabalhos posteriores de laboratório.
- Commits enviados ao GitHub na branch `hotfix/producao-utf8-coletor-20261027`: `b434024` (coletor Henry) e `e372a01` (sete textos corrompidos do módulo de solicitações).
- 36 testes aprovados em seis arquivos e ESLint aprovado. Build otimizado e checagem TypeScript executados no Ubuntu com sucesso.
- `prisma migrate deploy` confirmou 115 migrations disponíveis e nenhuma pendente. Não houve reset nem seed, pois não eram necessários para essas alterações.
- Backup do banco criado antes da publicação, com 1.698.906.335 bytes. `pg_restore --list` conseguiu ler o índice do arquivo. Mantidos os dois backups mais recentes do banco e os dois da aplicação.
- Verificação da release ativa e das imagens de web/worker passou. O bundle servido contém `Exclusão de Marcação` e não contém a variante corrompida pesquisada.
- O SHA-256 do coletor no container de produção corresponde ao arquivo publicado: `51c0c42ac91c9aa3452535e8ed137069ff1f78a694aec3287c0514a1d52f7c31`.
- `/api/ready` respondeu com PostgreSQL e Redis disponíveis, inclusive pelo endereço público. `/solicitacoes` sem autenticação respondeu com redirecionamento HTTP 307; não foi feita inspeção visual autenticada.
- Nas primeiras tentativas após o reinício, o relógio de Tabatinga retornou status Henry 050, tratado pelo worker como transitório. A publicação da correção está comprovada; essas tentativas não comprovam coleta de nova batida nem recuperação histórica.
- As saídas históricas omitidas, incluindo NSR 7144 de SIEL, não foram inseridas manualmente nem reprocessadas nesta implantação.
