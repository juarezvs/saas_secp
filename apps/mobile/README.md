# SECP Mobile

Flutter 3.47.7 / Dart 3.13.5, Android e iOS. Aplicativo institucional em desenvolvimento; não homologado para registrar frequência em produção. Nenhuma modalidade nova é ativada pelo aplicativo.

## Preparação e verificação

```
flutter pub get
flutter analyze
flutter test --concurrency=1
flutter run --flavor institucional --dart-define=API_BASE_URL=https://DNS-INSTITUCIONAL
```

O endereço deve ser HTTPS, sem caminho ou credenciais embutidas. Não fixar IP público. O login utiliza o autenticador institucional do SECP por gateway privado restrito. A senha só é enviada durante login/reautenticação e não é gravada.

Android requer SDK/Gradle e aparelho com Keystore em hardware. Gradle está limitado a uma tarefa, duas CPUs vistas pela JVM e heap de 1 GiB para preservar a estação. Não existe assinatura institucional de release no repositório; configurar externamente antes de distribuição. Emulador com chave apenas em software é recusado pela vinculação.

iOS requer macOS/Xcode, aparelho com Secure Enclave, certificados/provisionamento e conferência das permissões. O simulador não substitui o ensaio da chave em hardware. As duas plataformas compartilham UI/regras/contratos em Dart, com canais nativos somente para chave P-256 e âncora monotônica/identificação de boot.

## Fluxo do servidor

1. Configurar o DNS informado pelo NUTEC e autenticar.
2. Aguardar autorização do dispositivo. Um login não aprova o aparelho.
3. Consultar painel, biometria, áreas, marcações, espelho, sincronizações e notificações.
4. Iniciar captura, ler as informações de tratamento e permitir câmera/localização durante a operação.
5. O SECP valida desafio, PAD, modelo/identidade, política, dispositivo e área. O app só exibe confirmação após resposta oficial.
6. Se a resposta da tentativa online se perder, reconciliar o mesmo evento pela sincronização. Não criar outro UUID para reenviar o mesmo evento.
7. Encerrar sessão revoga o acesso central e remove tokens locais.

Dados pendentes ficam no armazenamento protegido do sistema operacional, limitados a 100 tentativas; imagens temporárias são eliminadas após leitura e novamente na finalização, com lista de recuperação para a próxima abertura. Não armazenar fotos/templates como parte da fila. A localização não é acompanhada continuamente. Sincronizar ao abrir/retomar e pelo botão, com backoff em falhas; não prometer execução quando o sistema operacional suspender/encerrar o app.

## Estados e contingência

`CONFIRMED`: marcação oficial. `REVIEW`: análise. `REJECTED`: recusa. `PENDING`, `VALIDATING` e `TEMPORARY_ERROR`: sem confirmação. Nunca considerar a assinatura do aparelho prova suficiente de presença, horário ou GPS.

O modo offline completo **não está implementado/homologado**: faltam inferência/PAD local e validação central das atestações/autorizações históricas. O aplicativo informa indisponibilidade e mantém essa modalidade bloqueada. A fila implementada reconcilia tentativas online assinadas.

Testes Dart validam contratos e transformação de assinatura, não câmera, localização real, Keystore/Secure Enclave, Kotlin/Swift ou APK/IPA. Consulte [pendências e homologação](../../docs/face-engine-mobile/03-homologacao-e-pendencias.md) antes de qualquer piloto.

## APK do laboratório de presença

A edição `laboratorio` tem identificador Android separado (`br.jus.trf1.secp.secp_mobile.lab`) e entrada `lib/main_lab.dart`. Abre o laboratório web autenticado em WebView e usa a mesma análise central de seis frames; não é a implementação nativa de marcação nem habilita as APIs móveis oficiais. O botão de encerrar remove cookies/armazenamento web, e a câmera é interrompida ao sair do aplicativo. Navegação fica restrita à origem HTTPS configurada, microfone/localização não são concedidos e erros TLS são recusados.

O certificado público da CA de desenvolvimento deve ser colocado no arquivo ignorado `android/app/src/laboratorioDebug/res/raw/lab_ca.crt`; nunca copiar a chave privada. A CA adicional só participa da configuração do flavor de laboratório em build `debug`. Não há aceitação genérica de certificados nem exigência de instalar essa CA no armazenamento global do celular.

Preparar dependências com `flutter pub get`. Para gerar APK ARM64 de teste no Windows:

```powershell
./scripts/build-android-lab.ps1 -LabBaseUrl https://IP-DO-PC:3443 -PublicCaCertificate C:/caminho/ca.crt
```

Executar na raiz do repositório. O script permite informar os diretórios do SDK Android e Flutter e usa Gradle com limites de recursos. O pacote usa assinatura de depuração; não é distribuição de produção. O endpoint e certificado devem corresponder ao ambiente autorizado. O APK não inclui senha, chave privada TLS ou token do motor.
