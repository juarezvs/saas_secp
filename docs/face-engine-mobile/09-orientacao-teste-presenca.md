# Orientação no teste de presença

Correção de 18/10/2026, no laboratório de desenvolvimento. O relato de resultado inconclusivo com “Faça o movimento indicado” corresponde ao motivo `FOLLOW_DIRECTION`.

## Causa e correção

O deslocamento do nariz é calculado sobre a imagem original da câmera. Virar para a direita da pessoa produz deslocamento negativo nessa imagem; virar para a esquerda produz deslocamento positivo. O motor apresentava a instrução oposta ao sinal que exigia na validação. A associação do comando foi corrigida: sinal negativo solicita `RIGHT`; positivo solicita `LEFT`.

A prévia agora funciona como um espelho, com transformação CSS aplicada somente ao vídeo exibido. A captura continua usando `drawImage(video, ...)`, sem espelhar o JPEG enviado ao motor. Texto, seta e comando de voz seguem o mesmo lado da pessoa. Não houve alteração nos limiares de movimento, retorno, continuidade de identidade, qualidade ou detector passivo.

## Como testar

1. No app, usar **Encerrar teste e sair** e abrir o laboratório novamente (isso limpa o cache da edição de teste). No PC, recarregar a página. Não é necessário reinstalar o APK 1.0.1-lab.
2. Selecionar o perfil Laboratório de presença e abrir Teste de presença.
3. Conferir a voz, iniciar olhando de frente e manter o celular parado.
4. Virar levemente o rosto para a própria direita ou esquerda, conforme solicitado. Manter até a próxima instrução e voltar de frente quando solicitado.

A atualização reinicia o motor e descarta desafios em andamento; iniciar um novo teste. Nenhum resultado registra ponto oficial. O teste com a câmera física do Samsung S24+ ainda depende da repetição pelo usuário; os ensaios automatizados não homologam o PAD.

## Evidências

- Suíte completa do motor: 27 testes aprovados, incluindo os dois sentidos anatômicos, recusa do sentido contrário e exigência de retorno à posição frontal.
- ESLint do componente alterado e verificação de espaços do Git aprovados.
- Motor publicado como `secp-face-engine:pad-direction-fix`; diagnóstico autenticado confirmou modelos carregados e `automaticMarkingReady=false`.
- Compilação web completa aprovada, incluindo TypeScript e geração das páginas. Fonte empacotada conferida com o arquivo de trabalho.
- Ensaio de navegador com câmera sintética assimétrica: a captura visual mostrou verde à esquerda e vermelho à direita, enquanto os JPEGs enviados mantiveram vermelho à esquerda e verde à direita. As duas sequências completaram seis capturas, com comandos `READY`, `FRONT`, `LEFT` ou `RIGHT`, e `RETURN`, sem erros de página. API de PAD e ponte de voz simuladas neste ensaio; a validação dos sinais do motor foi coberta separadamente pela suíte Python.
- Imagem web `secp-web:dev_20261018_pad_direction_fix`, identificador `sha256:57e9486741be5436ac5ec0f2bb311f583fd5df77aa4c006cd2ff3455b77a1a6a`, publicada em localhost e nos dois serviços HTTPS de desenvolvimento. Todos mantêm o laboratório habilitado e a marcação móvel oficial desabilitada. Login respondeu 200; certificados interno e externo foram validados por conexão local ao proxy TLS, sem ensaio pela rede celular.
