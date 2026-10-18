# Acesso ao laboratório e APK Android de teste

Ambiente de desenvolvimento desta estação. Produção e as modalidades novas de marcação permanecem desabilitadas. O APK desta etapa é uma **edição de laboratório**, que abre a tela web autenticada em WebView; não representa a conclusão dos fluxos nativos, offline ou de homologação previstos para o SECP Mobile.

**Atualização de 18/10/2026:** foi acrescentado um acesso externo separado, com NAT **APP SECP** e um APK próprio para dados móveis. Esta página descreve a edição interna original; consultar [acesso externo e instalação do APK](07-acesso-externo-app-secp.md) para testar pela operadora.

## PC Windows

Abra `http://localhost:3000/face-mobile/teste-presenca`. Entre com sua matrícula e senha do SECP de desenvolvimento. Para o usuário AM200401, foi criado o perfil restrito **Laboratório de presença (desenvolvimento)**, contendo somente a permissão de captura própria. Se a tela indicar falta de permissão, selecione esse perfil no seletor de perfis e abra novamente o endereço. Não foi alterada sua senha.

Leia as informações, marque a opção de iniciar a captura e clique em **Iniciar teste de presença**. Permita a webcam e siga as instruções. O resultado é experimental, sem cadastro biométrico ou ponto. Roteiro de ensaios: `05-teste-presenca-pc-s24.md`.

## Samsung S24+

1. Conecte o celular à rede interna ou VPN que alcance o PC `172.19.6.25`. O acesso interno foi preparado na porta HTTPS 3443; dados móveis sem essa conectividade não alcançam o laboratório.
2. Transfira o arquivo `outputs/mobile/secp-laboratorio-android-arm64.apk` para o celular. A cópia pode ser feita por USB ou pelo endereço de download publicado em desenvolvimento: `http://172.19.6.25:3000/downloads/secp-laboratorio-android-arm64.apk` (aproximadamente 124 MiB na edição 1.0.1-lab).
3. Abra o arquivo no Android e autorize a instalação por essa origem se solicitado. O pacote tem o nome **SECP Laboratório**, identificador `br.jus.trf1.secp.secp_mobile.lab` e assinatura de depuração. Ele pode coexistir com uma futura edição institucional.
4. Abra o aplicativo, toque em **Abrir laboratório e permitir câmera** e conceda a permissão de câmera.
5. Entre com sua matrícula no SECP de desenvolvimento, selecione o perfil de laboratório quando necessário e faça o teste de seis capturas. O APK retorna ao laboratório após o login; também há um ícone de rosto no topo para voltar ao teste depois de trocar o perfil. A senha não está embutida no APK.
6. Use o botão **Encerrar teste e sair** no topo do aplicativo para apagar a sessão web armazenada por essa edição.

O APK foi configurado para `https://172.19.6.25:3443`. A CA adicional é específica do desenvolvimento, incluída somente na edição de depuração. Não é necessário instalar essa CA no armazenamento global do Android. Se o certificado expirar ou o IP do PC mudar, é necessário renovar a configuração e gerar um novo APK; erros TLS não são ignorados. O navegador Chrome externo não recebe automaticamente a confiança nessa CA.

O certificado desta entrega vence em **17/11/2026 às 11h20 UTC**. A assinatura e o checksum do APK publicado foram verificados; detalhes em `outputs/mobile/build-info.json` e no relatório `04-evidencias-validacao.md`.

## Administração e rollback

O backup anterior à atualização está em `.tmp/backups/secp-dev-before-pad-lab-20261018.dump`, com checksum SHA-256 e validação do catálogo de restauração. As três migrations Face/Mobile são aditivas; não foi executado reset ou seed global. O script de catálogo criou apenas permissões novas; o acesso restrito de laboratório foi atribuído a AM200401 no banco local.

Os arquivos privados `.tmp/pad-lab-runtime/compose.json` e `web-override.json` guardam a configuração da estação e não pertencem ao Git. Não publicar seu conteúdo. O motor fica somente na rede privada Docker; o TLS de desenvolvimento se vincula exclusivamente ao IP interno `172.19.6.25:3443`, sem NAT de internet. O localhost continua na porta 3000. Não há regra nova de firewall ou alteração de rede de produção.

Para parar a infraestrutura adicional:

```powershell
docker compose -f .tmp/pad-lab-runtime/compose.json down
```

Para retornar o web local à configuração anterior:

```powershell
docker compose -f .tmp/compose.dev.campanhas.release.yaml up -d --no-deps web
```

Não apagar tabelas para rollback. O perfil `FACE_LAB_TESTER` pode ser inativado no cadastro de perfis se o teste terminar. Para reconstruir o APK com uma CA/URL autorizadas, consultar `apps/mobile/README.md` e `scripts/build-android-lab.ps1`.

## Limites de validação

Testes de compilação, assinatura, navegação e API não comprovam presença real nem resistência a ataques. O laboratório não emite autorização aproveitável para marcar ponto. A validação física no S24+ e na webcam deve ser feita pelo usuário; nenhum aparelho estava conectado por ADB durante a preparação.
