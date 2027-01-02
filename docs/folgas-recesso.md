# Conferência de folgas do recesso

Em **Recesso Forense → Conferência de folgas**, selecione o recesso e a competência. Abra **Origem por dia e portaria** para verificar o tempo reconhecido, a parte paga e a parte convertida.

O SECP soma os minutos reconhecidos para pecúnia de cada servidor em ordem de data, em todas as portarias do recesso. Respeita a carga convocada de cada dia e paga até 44 horas por mês. Dezembro e janeiro têm limites independentes. A opção direta por folga continua seguindo a regra de dois dias por dia trabalhado.

| Horas para pecúnia | Horas pagas | Excedente | Crédito em dobro | Dias de 6h | Saldo inicial |
| --- | --- | --- | --- | --- | --- |
| 44h | 44h | 0 | 0 | 0 | 0 |
| 45h30 | 44h | 1h30 | 3h | 0 | 3h |
| 48h | 44h | 4h | 8h | 1 | 2h |

Os valores são provisórios até a autorização da SECAD e a saída do modo de conferência. Datas duplicadas impedem a liberação do saldo e a inclusão no relatório de assentos.

## Compensação pela chefia

1. Combine com o servidor o uso dos minutos restantes da competência.
2. Depois de encerrado o dia do atraso, localize o servidor e abra **Compensar atraso de entrada**. O atraso deve ser posterior ao mês de origem.
3. Informe data, minutos e justificativa. Selecione **Aplicar no ponto** e confira o histórico.

O lançamento exige entrada e saída registradas, horário de início previsto e débito suficiente. Há uma compensação por dia. O sistema bloqueia autoabono, ponto homologado e movimento pendente ou validado no banco de horas. As batidas são preservadas. Se um recálculo reduzir o atraso ou o débito, os minutos liberados voltam ao saldo.

## SECAP e SEPAG

O **Relatório SECAP · CSV** considera os filtros da tela e separa os dias por opção dos dias convertidos. Use o total de dias inteiros para o assento e confira se já houve lançamento antes de repetir a operação.

A SEPAG pode **Devolver ao servidor** a competência autorizada pelo acompanhamento ou pelos detalhes da Central. Informe o motivo. O servidor precisa reenviar o período para homologação e aceite. Lote ativo, saldo em uso e recesso fechado impedem a devolução. A operação não desfaz lançamentos no SARH ou nos assentos.

## Publicação

Aplique a migração `20270102130000_saldo_folga_recesso` antes de ativar a versão da aplicação e dos processos de recálculo do ponto. A migração adiciona o registro de uso do saldo. O crédito é calculado a partir das convocações existentes. Confira lotes já confirmados antes de republicar valores de competências que ultrapassaram 44h.
