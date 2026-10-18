# Cabeçalho móvel e instruções por voz

Atualização do laboratório em 18/10/2026, na branch `feature/secp-app-external-lab`. As regras APP SECP, os destinos de rede e as modalidades de marcação não foram alterados por esta atualização.

## Navegação no celular

Em telas compactas, a identificação do SECP e a saída ficam na primeira linha. O seletor **Perfil ativo** aparece logo abaixo, com os perfis que o usuário já possui. As ferramentas de acessibilidade ocupam uma linha própria: tema, aumentar/restaurar/diminuir fonte, ajustes para dislexia e contraste. O cabeçalho informa sua altura ao menu lateral, para que o menu comece abaixo dele quando aberto.

Para mudar de perfil, tocar em **Perfil ativo** e selecionar o perfil desejado. O procedimento continua usando a validação de sessão existente; não concede novos perfis ou permissões.

## Teste de presença com voz

A opção **Instruções por voz** vem marcada. Antes da captura, tocar em **Ouvir instrução de teste** e ajustar o **volume de mídia** do aparelho. O volume de chamadas não controla necessariamente essa reprodução.

Ao iniciar, o teste orienta por voz a preparação, a posição de frente, o lado aleatório indicado pela seta e o retorno à posição inicial. A fala ocorre na mudança de fase; a captura aguarda a reprodução, com um limite de tempo, e mantém o tempo de posicionamento. As setas e o texto continuam disponíveis. Não é usado o microfone.

Se a voz estiver indisponível, a tela informa o problema e mantém as instruções visuais. No Android, conferir se há uma voz em português instalada no mecanismo de conversão de texto em fala do aparelho. O aplicativo usa uma voz local disponível e não baixa modelos automaticamente. A captura continua experimental, sem ponto oficial.

Cancelar, sair da página, encerrar o laboratório ou colocar o aplicativo em segundo plano interrompe a reprodução. A captura e a câmera seguem o encerramento já previsto para o laboratório.

## APK atualizado

É necessário instalar a edição **1.0.1-lab**, código base 2, para usar a voz nativa dentro do WebView Android. Os mesmos identificador e chave de assinatura de depuração permitem atualizar a instalação anterior.

- Rede da operadora: [APK externo](http://172.19.6.25:3000/downloads/secp-laboratorio-externo-android-arm64.apk). Baixar antes de desligar o Wi-Fi. Endpoint externo e NAT mantidos.
- Rede interna: [APK interno](http://172.19.6.25:3000/downloads/secp-laboratorio-android-arm64.apk).

O navegador de PC usa a síntese de voz disponível no navegador. O app Android utiliza `TextToSpeech` do sistema, sem novas dependências de voz, sem permissão de microfone e sem enviar imagens, matrícula ou texto livre para o leitor.

## Implementação e limites

A ponte do laboratório aceita somente os comandos fixos `READY`, `FRONT`, `LEFT`, `RIGHT`, `RETURN` e a interrupção. O Flutter verifica a origem HTTPS configurada, a rota do laboratório e o formato da mensagem. O leitor nativo é registrado somente no pacote de laboratório. A conclusão da fala é informada à página, e as esperas têm limites para preservar a janela do desafio.

Referências das APIs: [TextToSpeech Android](https://developer.android.com/reference/android/speech/tts/TextToSpeech), [UtteranceProgressListener](https://developer.android.com/reference/android/speech/tts/UtteranceProgressListener) e [WebViewController Flutter](https://pub.dev/documentation/webview_flutter/latest/webview_flutter/WebViewController-class.html).

As verificações automatizadas não substituem ouvir a voz no S24+, testar o volume ou validar movimentos com a câmera física. Elas também não homologam o PAD.

## Verificações da atualização

- Código no commit `77e4741`. Quatro testes da camada web de voz aprovados: correlação da resposta nativa, cancelamento, tempo limite e indisponibilidade. ESLint dos componentes alterados aprovado.
- Flutter Analyze sem apontamentos e teste da restrição de navegação aprovado. As duas edições Android compilaram com o leitor nativo. Assinaturas verificadas e iguais às anteriores; versão ARM64 efetiva `2002`, versão exibida `1.0.1-lab`. Certificados e endpoints de cada edição conferidos, sem incluir chaves privadas/tokens ou permissão de microfone nos APKs.
- Compilação web inicial completa, incluindo TypeScript e geração das páginas, aprovada. A compilação final altera somente os breakpoints CSS do cabeçalho em relação à primeira; essa diferença de fonte foi conferida por hash e comparação dos arquivos. Na compilação visual final, a checagem global de tipos não foi repetida por configuração exclusiva do contêiner temporário; a configuração do repositório permanece inalterada.
- Testes funcionais do fluxo de voz usam câmera sintética e uma ponte de voz simulada. Nenhuma apresentação facial real ou reprodução física no Samsung foi validada por automação.
- Navegador na versão final: larguras de 320, 360, 412, 768, 1024, 1280 e 1600 px sem transbordamento na fonte normal; seletor visível e troca efetiva entre Servidor e Laboratório aprovados. Menu móvel começa abaixo do cabeçalho. As duas sequências aleatórias passaram com seis capturas simuladas e comandos `READY`, `FRONT`, lado indicado e `RETURN`. Cancelamento durante a fala e aviso de voz indisponível aprovados; nenhum erro de execução no cliente.
- Ensaio adicional com fonte de 30 px em 320 px: cabeçalho e ferramentas permaneceram dentro da tela; o conteúdo geral da página apresentou uma largura de rolagem de 362 px nessa escala.
- Imagem publicada nos três serviços web de desenvolvimento: `secp-web:dev_20261018_app_ui_voice_final`, identificador `sha256:0b01d29b05191a31706ec5dffb468d0a18b4745b2b28eb46c661eaad503e6b80`. Inicialização do Oracle nativo preservada. Os acessos HTTPS interno e externo responderam 200 com certificado validado. Downloads dos dois APKs responderam 206 e apresentaram cabeçalho de APK válido.
