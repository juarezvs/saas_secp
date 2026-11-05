# Varredura de equipamentos biométricos — SJRR — 17/10/2026

Varredura executada a partir do Ubuntu de produção 172.19.5.244. Foram verificados 762 endereços, nas faixas 172.29.5.0/24, 172.29.9.0/24 e 172.29.10.0/24, nas portas TCP 80, 443, 3000, 3001, 8080 e 8443: 4.572 verificações, limitadas a 20 novas conexões por segundo e 24 simultâneas.

Resultado: 38 IPs responderam em alguma porta. Foram reconhecidos 12 dos 15 equipamentos cadastrados: seis Face iD, dois iDUHF e quatro Henry. Nenhum biométrico novo foi confirmado. Nenhuma mudança de IP dos três equipamentos ausentes pôde ser comprovada.

## Equipamentos cadastrados e resultado

| Equipamento | IP cadastrado | Portas abertas | Resultado |
|---|---|---|---|
| IDFACE CATRACA BALC. ENTRADA | 172.29.9.35 | 80 | Control iD autenticado; vínculo Monitor confere |
| IDFACE CATRACA BALC. SAIDA | 172.29.9.38 | 80 | Control iD autenticado; vínculo Monitor confere |
| IDFACE GARAGEM - SAIDA | 172.29.5.44 | — | Sem resposta nas portas verificadas; ping sem resposta |
| IDFACE GARAGEM - ENTRADA | 172.29.5.43 | — | Sem resposta nas portas verificadas; ping sem resposta |
| IDFACE PNE - ENTRADA | 172.29.9.36 | 80 | Control iD autenticado; vínculo Monitor confere |
| IDFACE PNE - SAIDA | 172.29.9.37 | 80 | Control iD autenticado; vínculo Monitor confere |
| IDFACE TORNIQUETE - ENTRADA | 172.29.5.33 | 80 | Control iD autenticado; vínculo Monitor confere |
| IDFACE TORNIQUETE - SAIDA | 172.29.5.34 | 80 | Control iD autenticado; vínculo Monitor confere |
| CANCELA ENTRADA | 172.29.10.92 | 80 | Control iD autenticado; vínculo Monitor confere |
| CANCELA SAIDA | 172.29.10.93 | 80 | Control iD autenticado; vínculo Monitor confere |
| CATRACA GARAGEM | 172.29.5.131 | — | Sem resposta nas portas verificadas; ping sem resposta |
| CATRACA PNE | 172.29.10.95 | 80, 3000 | Página Henry e coleta TCP 3000 acessíveis |
| CATRACA RECEPCAO | 172.29.10.94 | 80, 3000 | Página Henry e coleta TCP 3000 acessíveis |
| TORNIQUETE ENTRADA | 172.29.10.97 | 80, 3000 | Página Henry e coleta TCP 3000 acessíveis |
| TORNIQUETE SAIDA | 172.29.10.98 | 80, 3000 | Página Henry e coleta TCP 3000 acessíveis |

## Identificação física dos Control iD acessíveis

Os oito equipamentos autenticaram com as credenciais já cadastradas na SJRR. O UUID configurado no caminho do Monitor corresponde ao cadastro do SECP em cada caso. Os endereços consultados informaram máscara 255.255.255.0 e DHCP desabilitado. Foram lidos apenas dados do sistema e do Monitor; não foram coletados templates ou cadastros pessoais.

| IP | Número de série | MAC | Firmware |
|---|---|---|---|
| 172.29.10.92 | 0N0100/0034F1 | FC:52:CE:8D:B0:C4 | 5.14.9 |
| 172.29.10.93 | 0N0100/000001 | FC:52:CE:21:00:01 | 5.15.5 |
| 172.29.5.33 | 0M0200/0315BB | FC:52:CE:91:1D:4B | 6.20.16 |
| 172.29.5.34 | 0M0200/0315CF | FC:52:CE:91:1D:73 | 6.20.16 |
| 172.29.9.35 | 0M0200/0315F2 | FC:52:CE:91:1D:BE | 6.20.16 |
| 172.29.9.36 | 0M0200/0315DE | FC:52:CE:91:1D:90 | 6.20.16 |
| 172.29.9.37 | 0M0200/0315B8 | FC:52:CE:91:1D:45 | 6.20.16 |
| 172.29.9.38 | 0M0200/0315EC | FC:52:CE:91:1D:B2 | 6.20.16 |

A consulta de identidade usa a [API oficial system_information](https://www.controlid.com.br/docs/access-api-pt/sistema/obter-informacoes-do-sistema/), que informa série, MAC e parâmetros de rede.

## Ausentes e limites da conclusão

- 172.29.5.43: Face iD garagem entrada.
- 172.29.5.44: Face iD garagem saída.
- 172.29.5.131: Henry catraca garagem.

Os três foram testados novamente nas seis portas, com timeout de três segundos, além de ping. Não responderam. O cadastro não possui números de série/MAC desses equipamentos; isso limita a comprovação de identidade caso apareçam em outro endereço.

Como os três ausentes pertencem à garagem, um problema comum de alimentação, switch, enlace ou VLAN é uma hipótese a verificar localmente. A varredura não comprova essa causa e não descarta IPs em outra faixa ou serviços bloqueados por regras de rede.

Endereços adicionais sem identificação biométrica: 172.29.5.39 apresenta servidor embarcado com autenticação HTTP; 172.29.5.54 apresenta WBRC/NBK-N2; 172.29.9.27 apresentou Microsoft-IIS/10.0 na verificação complementar. Nenhum deles foi classificado como biométrico nem recebeu tentativa de login.

O levantamento cobre somente as três faixas acima e as portas indicadas. Equipamentos com portas diferentes, serviços desabilitados, filtros de rede ou em outras VLANs podem não ser detectados. Para ampliar a busca é necessário conhecer essas outras faixas ou consultar as concessões DHCP/tabelas MAC do switch da garagem.

Nenhuma configuração dos equipamentos ou cadastro do SECP foi alterado. Os resultados técnicos estão em /opt/secp/operacoes/descoberta-sjrr-20261017 no servidor.
