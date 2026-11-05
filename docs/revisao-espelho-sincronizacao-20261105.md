# Revisão do espelho e da sincronização — 05/11/2026

## Diagnóstico

Na produção, o afastamento de AM200401 para 03/11/2026 a 18/11/2026
estava sincronizado e ativo, mas com situação MARCADA no próprio SARH.
A regra compartilhada do espelho e do banco de horas aceitava apenas GOZADA.
Foi identificado também o disparo paralelo da sincronização e do recálculo no
login, e a possibilidade de novo recálculo por acesso enquanto o login sincronizava.

A validação real também encontrou truncamento de matrículas com sete dígitos na
consulta de substituições (LPAD com tamanho fixo seis). A consulta foi corrigida
nas seleções e junções para preservar todos os dígitos. O bloqueio por erro de
sincronização impediu o recálculo enquanto essa inconsistência existia.

## Comportamento corrigido

- Férias MARCADA e GOZADA ativas dispensam a jornada dentro do intervalo
  inclusivo de início e fim. Situações ADIADA, INTERROMPIDA, SUSPENSA,
  INDISPONIBILIZADA, CANCELADA, ANTECIPADA e situações desconhecidas não abonam.
- O espelho e o banco de horas usam a mesma regra. Férias válidas têm prioridade
  sobre a dispensa administrativa no espelho, como já ocorria para GOZADA.
- O login solicita a sincronização e o worker solicita o recálculo após a
  confirmação de execução CONCLUIDA, sem erros nem conflitos.
- O acesso ao espelho solicita sincronização seguida do recálculo quando a
  competência não tem processamento e sincronização recentes (janela de cinco minutos). Refreshes
  de acompanhamento reutilizam o processamento em andamento. Falhas exigem
  nova tentativa pelo comando de atualização, sem laço de reprocessamento.
- A atualização manual usa o mesmo fluxo de sincronização antes do recálculo.
- Login e worker do espelho compartilham exclusão por matrícula no Redis,
  com renovação e liberação por token. Competências da mesma pessoa também
  respeitam essa exclusão. Solicitações simultâneas da mesma competência são
  deduplicadas durante o enfileiramento.
- A etapa real de cada endpoint é publicada no job e apresentada pelo toast.
  O acompanhamento consulta o estado a cada 2,5 segundos; o sucesso só é
  apresentado após a conclusão. Erros SARH também são apresentados.
- O worker controla a conclusão do processamento; o serviço mensal não marca
  a competência como atualizada antecipadamente quando chamado pelo worker.

## Dados revisados no fluxo

A sincronização inclui lotações, cargos, cadastro da pessoa, histórico de
lotação, tipos de afastamento, licenças/ausências/afastamentos, férias, chefias,
substituições e calendário institucional. A consulta SARH de afastamentos reúne
RH_LICENCA/RH_PERIODO_LICENCA, RH_FERIAS/RH_PERIODO_FERIAS,
RH_AFASTAMENTO, RH_AFASTAMENTOS_DIVERSOS e RH_FREQUENCIA_ESPECIAL
(viagem a serviço). Licenças especiais cadastradas como licença seguem o mesmo
tratamento por tipo e vigência.

Após sincronizar, o recálculo mensal utiliza também marcações e suas datas
operacionais, jornada/escala vigente, calendário, dispensas administrativas,
solicitações deferidas, regulamentação e movimentos de banco de horas.
Continuam aplicáveis os bloqueios existentes de homologação e envio do espelho.

## Validação

158 testes aprovados em 21 arquivos dos módulos de apuração, recálculo e SARH.
Incluem o período exato de novembro, limites de vigência, férias inválidas e
inativas, licenças, concessão compensatória, viagem, espera pela sincronização,
falha/cancelamento/conflito, exclusão entre processos e transições do toast.
Checagem TypeScript e lint também executados.

A publicação utiliza a release `prod_20261105_espelho_ferias`, com backup do banco
e preservação da release anterior em `/opt/secp/backups/espelho-20261105-release-anterior.txt`.

## Conferência em produção

A sincronização completa e o recálculo de AM200401 concluíram em 05/11/2026 às
09h59 (Manaus), com processamento ATUALIZADO e sem erro. Foram conferidos os
16 dias de 03/11 a 18/11: todos com jornada prevista zero e débito zero. A consulta
dos dados do PDF retornou os mesmos 16 dias corrigidos. Não foram encontrados
movimentos de débito PENDENTE ou VALIDADO no banco de horas para esse período.
O status original MARCADA foi preservado no SARH.
