# Acesso externo do laboratório — APP SECP

Configurado em 18/10/2026 no pfSense interno `172.19.1.13`, por solicitação do administrador, para testar o aplicativo pela conexão móvel. O destino é o desenvolvimento desta estação, não o servidor de produção.

O APK foi atualizado para `1.0.1-lab`, com instruções por voz e ajustes de navegação. Consultar [interface móvel e voz](08-interface-mobile-e-instrucoes-voz.md).

## NAT e firewall

| Interface | Endereço externo | Protocolo/porta | Destino interno | Descrição |
|---|---|---|---|---|
| WAN (`vmx0`) | `45.236.9.178` | TCP 3443 | `172.19.6.25:3444` | APP SECP |
| WAN2 (`vmx1`) | `45.236.220.182` | TCP 3443 | `172.19.6.25:3444` | APP SECP |

Foram adicionadas duas entradas de port forward e duas regras de firewall associadas, identificadas pelo pfSense como `NAT APP SECP`. A documentação da [Netgate sobre NAT com múltiplas WANs](https://docs.netgate.com/pfsense/en/latest/multiwan/nat.html) descreve uma entrada de encaminhamento por interface WAN.

As dez entradas NAT e as 132 regras de firewall anteriores foram comparadas com um snapshot anterior à alteração: conteúdo e ordem preservados. As demais seções da configuração também foram preservadas, exceto os metadados de revisão esperados. Não foram alterados gateways, rotas, regras existentes, serviços de produção ou opções globais de NAT reflection. As regras novas têm reflection desabilitado, para o teste solicitado pela operadora.

O recarregamento terminou em `Done`. A leitura de `pfctl -sn` confirmou os dois redirecionamentos ativos. A leitura de `pfctl -sr` confirmou as regras associadas com `reply-to` para os respectivos gateways das WANs. O teste de porta do próprio pfSense alcançou `172.19.6.25:3444`.

## Desenvolvimento e certificado

O acesso externo usa os contêineres adicionais `secp-web-pad-lab-external` e `secp-pad-lab-external-tls`, na rede privada Docker existente. O proxy publica somente `172.19.6.25:3444`, aceita os hosts configurados e encaminha HTTPS para a aplicação. A URL de autenticação é inferida dos cabeçalhos do proxy, preservando a origem pública após o login em ambos os links.

O laboratório interno `https://172.19.6.25:3443`, seu certificado e o APK interno anterior foram preservados. O APK externo tem uma CA exclusiva de desenvolvimento embutida apenas na edição de depuração. O certificado cobre os dois IPs públicos e vence em **17/11/2026 às 15h49m57s UTC**. O navegador externo não recebe automaticamente essa confiança. Não houve aceitação genérica de certificados nem instalação de CA no Android inteiro.

Os arquivos de execução e certificados privados ficam em `.tmp/pad-lab-external-runtime`, fora do Git e da pasta de downloads. O pacote não contém senha do pfSense, chave privada TLS ou token do motor. `SECP_FACE_MOBILE_V2` permanece `false`; o laboratório não registra ponto oficial.

## Instalação e teste no Samsung S24+

1. Ainda na rede interna, baixar [o APK externo](http://172.19.6.25:3000/downloads/secp-laboratorio-externo-android-arm64.apk) e instalar/atualizar **SECP Laboratório**. Também é possível transferir o arquivo `outputs/mobile/secp-laboratorio-externo-android-arm64.apk` por USB.
2. Desligar o Wi-Fi e usar os dados móveis da operadora.
3. Abrir o aplicativo e tocar em **Abrir laboratório e permitir câmera**. Esta edição usa `https://45.236.9.178:3443`.
4. Entrar com as credenciais do SECP de desenvolvimento. Selecionar **Laboratório de presença (desenvolvimento)** se necessário e abrir o teste de presença.
5. Seguir as instruções de captura. Ao terminar, usar **Encerrar teste e sair**.

O segundo endereço, `https://45.236.220.182:3443`, também tem NAT configurado; o APK distribuído utiliza o primeiro. Não há troca automática de WAN no aplicativo. A estação Windows e os contêineres precisam estar ligados para o acesso funcionar.

APK ARM64, assinatura debug verificada, pacote `br.jus.trf1.secp.secp_mobile.lab`. O tamanho e SHA-256 da edição atual constam em `outputs/mobile/build-info-externo.json` e no arquivo de checksum ao lado do APK. A atualização mantém a assinatura da edição anterior.

## Evidências e limites

- Certificado, SAN dos dois IPs e resposta HTTP 200 verificados com a CA específica, sem desabilitar a validação TLS nessa verificação.
- Login real com a conta administrativa já existente no desenvolvimento passou em ambas as origens públicas, preservando a origem no redirecionamento.
- Com uma sessão temporária do próprio servidor de teste, a página e o início de desafio responderam 200 nas duas origens. Um frame sintético sem rosto retornou `INCONCLUSIVE`, `officialMarking=false`; a API móvel oficial continuou retornando 403. Nenhuma imagem real de pessoa foi usada.
- Esses testes da aplicação usaram um proxy local que preserva a autoridade HTTPS pública, mas conecta diretamente ao novo frontend interno. **Não comprovam ingresso pela WAN, roteamento da operadora nem câmera física do celular.** A validação final pela operadora cabe ao teste do passo a passo acima.
- O download do APK respondeu HTTP 206 para solicitação parcial e apresentou cabeçalho de APK válido. Assinatura, arquitetura ARM64, certificado público embutido, URL compilada e ausência das chaves/tokens privados do ambiente foram verificados.

## Desativação do acesso de teste

No pfSense, desabilitar somente as duas entradas **APP SECP**, aplicar e confirmar que as regras associadas foram desabilitadas. Não restaurar o snapshot inteiro como procedimento rotineiro, para evitar sobrescrever outras alterações administrativas posteriores.

Para parar apenas os contêineres externos nesta estação:

```powershell
docker compose -f .tmp/pad-lab-external-runtime/compose.json down
```

O laboratório interno, o localhost e os dados permanecem disponíveis. Backups privados do firewall não devem ser anexados ao Git ou disponibilizados no diretório público de downloads.
