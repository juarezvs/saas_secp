# Central de Conferência Financeira da SEPAG

## Exportação para Folha

Com permissão de exportação, cada competência com resultados na grade exibe **Exportação de Teste** na prévia e **Exportação para Folha** após a liberação.

Na prévia, o TXT com prefixo `TESTE-PREVIA` usa a soma provisória dos dias com ponto completo e base válida. A consulta de vínculo usa a folha mensal da competência. O mês de pagamento determina a rubrica simulada das horas extras no mesmo exercício (114050) ou em exercício posterior (161094). O arquivo mantém o layout de importação e deve ser usado somente em ambiente de teste. Não há confirmação ou criação de lotes.

Após a liberação, somente os registros confirmados e sem bloqueios são elegíveis. A busca, a competência e a situação limitam o TXT. A marcação de linhas continua reservada às ações por seleção. Confira os lotes confirmados sem alerta ou divergência, escolha a chave da folha quando necessário e selecione **I** para incluir ou **S** para substituir. A operação vale para todo o arquivo.

Cada lançamento leva a matrícula cadastrada, o SEQUDEPE do cadastro de servidores da folha de destino (ADMFPT52), a rubrica de pagamento confirmada e o total em pecúnia do servidor na competência trabalhada. O mês e ano são da competência mesmo para pagamentos no exercício seguinte. Não há soma entre chaves distintas. Vínculo ausente ou ambíguo bloqueia o arquivo inteiro. A exportação não escreve no SARH.

Informe mês e ano do pagamento. O servidor recalcula o IR por matrícula, com arredondamento para centavos. Se o exercício informado exigir rubrica diferente da confirmada, confira a folha de destino. A exportação será bloqueada.

- No mesmo exercício, o TXT usa 114050 e 511001 com 27,5% do bruto individual.
- Para exercícios anteriores, usa 161094 e 511157. O IR exclusivo de RRA é calculado sobre o bruto da competência, separado do salário, pela tabela progressiva do pagamento em `src/modules/sepag/irrf.ts`. Os limites e a dedução são multiplicados pelo número de meses (NM). Sem tabela cadastrada a exportação é bloqueada.
- Para dezembro isolado mantenha NM = 1, identificado pelo SARH pela competência. O NM é único por arquivo e consta no nome do TXT. O leiaute permanece com sete colunas, sem campo NM. Só altere o parâmetro para valores já acumulados e confira o NM no SARH. O SECP não agrega competências distintas.
- Se o IR de RRA for zero, só o rendimento é enviado. Em substituições, confira descontos anteriores no SARH, pois a omissão de 511157 não solicita estorno.

A conciliação existente verifica a rubrica de horas extras.

O TXT usa Windows-1252 sem BOM, TAB, CRLF final e o cabeçalho `MAT SEQDEP RUBRICA VALOR ANO MÊS SUBSTITUIR`. Valores em reais têm duas casas com vírgula e o mês não tem zero à esquerda.

### Pesquisa de rubricas

Digite o código de rendimento do SARH ou pesquise pelo nome no campo **Descrição**. A lista aceita acentos, siglas e níveis como FC-05 e CJ-03. Clique ou selecione com as setas e Enter. Trocar o código limpa o valor anterior. A seleção de uma rubrica tabelada sugere o valor integral mensal, que a SEPAG pode revisar antes de salvar.

O catálogo vem de ADMFPT10 e a referência de FC/CJ vem da folha normal de ADMFPT02 da competência, com indicação da última referência disponível se a nova ainda não existir. A consulta é restrita ao órgão autorizado, com cache por órgão e competência de cinco minutos. Não são usados pagamentos individuais como tabela.

Para AQ a partir de janeiro de 2026, confira os fatores na [tabela do CJF](https://www.cjf.jus.br/cjf/transparencia-publica-1/informacoes-sobre-pessoal/estrutura-remuneratoria/2026/tabela-de-remuneracao-de-servidores/view/%2B%2Bwidget%2B%2Bform.widgets.arquivo/%40%40download/TABELA%2BSERV%2B2026_JULHO.pdf). A sugestão de treinamento, especialização ou certificação é unitária. Selecione a quantidade aplicável. Para a rubrica genérica de títulos, escolha a modalidade para preencher o valor. A sugestão não comprova titularidade. Sem referência confiável, preencha manualmente.

A rota `/central-sepag` usa o perfil ativo e os órgãos vinculados à sessão. O perfil SEPAG administra o Recesso Forense na seccional vinculada, com consulta, gestão, aceite e folha. Em Acompanhamento, o atalho **Fila da SEPAG** abre a visão financeira. O perfil recebe seis permissões seccionais do recurso `sepag` (consultar, ajustar-base, conferir, confirmar, exportar e conciliar). Conferir inclui registrar pendências. Nenhum usuário é vinculado pelo seed.

## Publicação

Usar a versão baseada na linha de produção, sem incluir migrations de laboratório. O deploy padrão executa `prisma migrate deploy` e `prisma db seed`. A migration `20261226160000_central_sepag` acrescenta o histórico. O seed cria os vínculos ausentes sem substituir menus, vínculos locais ou desativações existentes. Conferir os acessos de quem já tem o perfil SEPAG.

Em uma publicação seletiva, após a migration, executar `npx tsx prisma/seed.ts --somente-sepag` no serviço de seed da nova versão. Essa opção não executa o cadastro inicial do administrador nem sincroniza outros perfis. Em ambos os casos atualizar a sessão após a renovação do cache de permissões. Verificar no menu do perfil os itens Central de Conferência Financeira e Recesso forense.

## Ajustes da base

A permissão `sepag:ajustar-base:seccional` permite editar a composição da base de um servidor no recesso, inclusive na prévia. O seed seletivo acima concede a permissão ao perfil SEPAG. Os ajustes usam o histórico existente, sem nova migration ou escrita no SARH.

- Clique no nome e em **Ajustar rubricas da competência** para incluir, editar, excluir ou reincluir parcelas. Em **Incluir rubrica**, informe código, descrição e valor em reais. Os códigos manuais não podem repetir uma parcela ativa. A edição mantém visível a identificação original do SARH. Os dias com base específica mantêm sua composição.
- Clique na data para conferir o cálculo e navegar pelos dias do servidor. Para uma data única com trabalho apurado, inclua, edite ou exclua parcelas no próprio modal ou informe uma base em reais. **Usar base da competência** remove a exceção diária.
- Confira o recálculo, informe o motivo e salve. A competência volta a pendente. Após a liberação, confira novamente os valores antes de confirmar. Lotes confirmados mantêm sua memória para consulta.
- Se a composição do SARH mudar ou uma exceção perder a convocação ou o trabalho apurado, confira a origem antes de descartar os ajustes da competência e refazê-los. A conferência fica bloqueada durante o conflito.

## Operação

Enquanto o recesso estiver em conferência, a tarja PRÉVIA identifica a consulta das convocações publicadas em pecúnia. Confira as horas previstas, a base, a hora de recesso e as estimativas por dia com ponto completo, limitadas à convocação. Não há totais financeiros, seleção para pagamento, decisões ou exportações oficiais nessa etapa. Após a liberação, use Atualizar bases para ver os itens aceitos pela SECAD.

1. Selecionar órgão e recesso liberado. A grade agrupa por matrícula e competência as convocações publicadas em pecúnia com aceite diário e mensal da SECAD. Clicar no nome para conferir os dias, as rubricas da base, os limites e as aprovações.
2. Registrar uma pendência com motivo ou conferir os valores. Para requisitados, validar a remuneração de origem. Mudanças nos dados exigem nova conferência.
3. Confirmar até 200 itens da mesma competência. Digite os oito números do identificador da folha ou selecione uma sugestão. As sugestões incluem suplementares de recesso. A consulta por chave aceita também outras folhas existentes no SARH, inclusive de teste. Confira a descrição retornada, o mês previsto de pagamento e a rubrica antes de confirmar. O SECP revalida a descrição e verifica lançamentos duplicados. O SARH apresenta a chave no formato MM/AAAA-NN. Por exemplo, 01/2026-15 corresponde a ADMFPT50.CHAVE_FOLHA de 15/01/2026. A chave identifica o destino e não informa a data efetiva de pagamento. O SECP usa 114050 para o exercício corrente e 161094 para exercício anterior. Os códigos seguem o histórico observado e devem ser homologados pela SEPAG. Processo e empenho são opcionais.
4. Filtrar pelo lote e selecionar os itens para gerar a relação de conferência em Excel, CSV ou PDF. Os arquivos não constituem leiaute homologado de importação. O lançamento continua no SARH.
5. Conciliar a seleção após o processamento. O SECP compara a digitação (ADMFPT55) e a ficha (ADMFPT54), incluindo chave, matrícula, rubrica, sequencial e centavos. Mês e ano são verificados quando preenchidos. Investigar duplicidades, ausências ou diferenças e repetir a consulta após a regularização. Conciliação não atesta crédito bancário.

## Reversões

- **Cancelar Conferência** usa a permissão de conferir. Marque os itens conferidos de uma competência, informe o motivo e confirme. Eles voltam a **A conferir**, com os ajustes mantidos.
- **Desconfirmar Lote** usa a permissão de confirmar. Marque um integrante e revise a lista completa, inclusive os itens ocultos pelo filtro. Confirme o lote inteiro e informe o motivo. A desconfirmação ocorre somente no SECP, inclusive para itens conciliados. Se o arquivo já foi importado, exclua os lançamentos correspondentes diretamente no SARH antes de importar novamente. Descarte os TXT antigos. Os itens voltam a **Conferido**, sujeitos a nova conferência quando houver alteração de origem.

As reversões registram autor, data e motivo em nova versão. Nenhuma delas exclui lançamentos ou folhas no SARH. Lotes confirmados não são editáveis. Se a fonte mudar, a memória original permanece no histórico e a exportação é bloqueada. A Central não executa estornos, retificações ou escrita no SARH.
