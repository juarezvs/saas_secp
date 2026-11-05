# Reconcilia??o do ponto ? Tabatinga ? 27/10/2026

Confer?ncia da mem?ria do rel?gio HENRY-TABATINGA entre 27/09 e 27/10/2026, at? a posi??o 7168 confirmada pelo equipamento no in?cio da leitura. Hor?rios deste relat?rio: Tabatinga (America/Eirunepe, UTC?05:00).

## Resultado

- 311 batidas de ponto conferidas; a sequ?ncia de NSRs lida desde 6832 at? 7168 foi validada sem lacunas. Registros administrativos foram exclu?dos da contagem de batidas.
- 303 batidas j? tinham v?nculo com marca??es do SECP; duas coincidiam com ajustes administrativos existentes e foram preservadas.
- Seis batidas ausentes, de cinco servidores, foram importadas pelo fluxo normal, auditadas e tiveram os dias e o banco de horas recalculados.
- Valida??o final pela consulta usada no espelho: 306 batidas representadas por marca??es no espelho, duas por ajustes j? existentes e tr?s com cancelamento anterior preservado. Nenhuma aus?ncia sem explica??o permaneceu no intervalo conferido.
- Cursor da coleta autom?tica preservado: 7169 ? 7169.
- Nenhuma marca??o cancelada foi reativada. N?o houve reset, migration ou seed nesta recupera??o.

## Batidas recuperadas

| Matr?cula | Servidor | Data e hora em Tabatinga | NSR | Tipo ap?s processamento |
|---|---|---|---|---|
| AM36903 | FLAVIANE APARICIO MAIA | 22/10/2026, 08:57 | 000007108 | ENTRADA |
| AM200029 | CLAUDENEI FREITAS COSTA | 22/10/2026, 17:23 | 000007114 | SAIDA |
| AM200317 | REINALDO ANTONIO FERREIRA | 22/10/2026, 18:03 | 000007116 | SAIDA |
| AM200409 | FREDSON SOUZA DA COSTA | 23/10/2026, 08:40 | 000007123 | ENTRADA |
| AM200413 | SIEL BEZERRA DA SILVA | 24/10/2026, 15:24 | 000007144 | SAIDA |
| AM200029 | CLAUDENEI FREITAS COSTA | 26/10/2026, 18:48 | 000007159 | SAIDA |

As seis marca??es foram confirmadas como v?lidas na consulta mensal que alimenta o espelho, com apura??es di?rias recalculadas. SIEL passou a ter, em 24/10, entrada ?s 07:31 e sa?da ?s 15:24.

## Evid?ncias e rastreabilidade

- Leitura integral conclu?da em 2026-10-27T15:32:10.175Z.
- Valida??o final conclu?da em 2026-10-27T15:34:35.447Z.
- As inclus?es usam origem EQUIPAMENTO_BIOMETRICO, NSR original e payload da leitura f?sica, identificado pela opera??o RECONCILIACAO_TABATINGA_20261027.
- Auditoria de produ??o: eventos MARCACAO_BRUTA_PROCESSADA e RECONCILIACAO_RELOGIO_TABATINGA para cada recupera??o.
- Respostas brutas, estado anterior e resultados detalhados foram preservados nos arquivos privados de confer?ncia e recupera??o em .tmp do checkout operacional. Eles n?o foram publicados no GitHub.

As leituras exigiram repeti??o por instabilidade do equipamento. O bloqueio distribu?do foi usado durante a coleta hist?rica e liberado ao final; a rotina autom?tica pode retomar suas consultas.
