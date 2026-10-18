# Laboratório de presença — PC Windows e Samsung S24+

O usuário informou esses dois dispositivos em 18/10/2026. Não há solução PAD institucional homologada. Foi implementado um laboratório com um desafio curto e o classificador local anti-spoof-mn3. **O resultado não registra ponto, não cadastra/ativa biometria e não libera modalidades.** Nenhum ensaio presencial foi realizado pelo desenvolvimento.

## Preparação pelo administrador

1. Preparar os modelos com `python services/face-engine/download_models.py --with-pad-candidate`, preservando manifesto, hashes e licenças. Instalar as dependências privadas do motor conforme o documento de operação.
2. No motor privado, configurar `FACE_PAD_EXPERIMENTAL=true` e `FACE_PAD_LAB_ENABLED=true`, além do token e manifesto existentes. Usar um único worker, limites de CPU/memória e nenhuma porta do motor acessível pelo celular/internet. No compose, as duas opções novas têm padrão `false`.
3. No web de **desenvolvimento**, configurar `SECP_PAD_LAB_ENABLED=true`, `FACE_ENGINE_URL` e o token de serviço. Não é necessário habilitar `SECP_FACE_MOBILE_V2`, criar políticas normativas, aplicar novas migrations ou executar seed para o laboratório em si. O usuário precisa estar autenticado, ter a permissão dinâmica `face-mobile:capturar:proprio` e vínculo funcional ativo. Essa permissão deve ser concedida pelo RBAC existente quando autorizada; o laboratório não a concede.
4. Publicar a versão atual do web no ambiente de desenvolvimento. O localhost existente não é atualizado apenas por editar esses arquivos. Acessar `/face-mobile/teste-presenca`, também disponível por link em “Minha biometria 2.0”.
5. No PC, `localhost` permite solicitar câmera. No S24+, usar um hostname **HTTPS confiável pelo Android**, apontando para o web de desenvolvimento e com login institucional acessível. O `localhost` do celular aponta para o próprio celular. Acesso HTTP pelo IP do PC não fornece o contexto seguro necessário para câmera; não desativar proteções do navegador. O gateway móvel restrito não publica esta página web automaticamente.

Estas instruções preparam o ambiente; não indicam que o serviço já está publicado ou que um APK foi entregue. Não alterar produção para executar este laboratório.

## Uso pelo servidor

1. Abra “Teste de presença”, leia as informações e marque que deseja iniciar a captura experimental.
2. Clique em “Iniciar teste de presença” e permita o acesso à câmera frontal/webcam. Fique sozinho na imagem, com iluminação uniforme e sem contraluz.
3. Olhe de frente. Ao aparecer a seta, vire levemente o rosto para o lado indicado na **imagem sem espelhamento**. Mantenha a posição até a instrução seguinte e volte a olhar de frente.
4. As seis capturas são automáticas. São aproximadamente dez segundos, mais processamento/rede. Não é necessário sorrir ou piscar sob comando.
5. Leia o resultado. A câmera é fechada ao terminar, cancelar, sair da página ou ocultar a aba. Em caso de erro/inconclusão, ajuste luz/distância e inicie um desafio novo. O botão pode permanecer em andamento até terminar uma solicitação já iniciada, mas cancelar fecha a câmera imediatamente.

## O que é verificado

O servidor privado gera o lado aleatoriamente e só o informa após receber as duas imagens iniciais. A sessão dura até 45 segundos, pertence ao usuário autenticado e aceita seis frames na ordem, com espaçamento de 0,6 a 12 segundos. Cada pessoa tem um desafio ativo e o processo limita o total a 32. Imagens com bytes idênticos são recusadas por até 60 segundos; não há armazenamento de suas cópias.

Em cada captura, o motor exige um rosto, qualidade mínima, sinal experimental de imagem real de pelo menos 0,9, continuidade do embedding SFace com similaridade mínima de 0,65 e deslocamento relativo dos landmarks conforme a fase. Movimento é apenas um indício complementar; não é estimativa 3D calibrada. Os limiares são hipóteses de teste, sujeitos a falsos positivos/negativos. Scores e landmarks enviados pelo navegador não são aceitos como evidência.

Imagens e embeddings de teste não são gravados em banco/disco nem retornados ao navegador. O primeiro embedding permanece somente na memória da sessão; expira em até 45 segundos, com limpeza periódica de até cinco segundos adicionais quando o motor estiver livre. Reiniciar o motor invalida os desafios. Não registrar corpos de requisições em proxy/APM/logs. O endpoint privado exige bearer; o web exige sessão, permissão atual, vínculo ativo e origem correspondente.

Resultados: `TEST_ACCEPTED` significa apenas que as condições experimentais foram atendidas; `TEST_REJECTED` indica sinal de ataque/troca de rosto; `INCONCLUSIVE` exige nova tentativa ou ajuste. Todos retornam `officialMarking=false`. Não há `verificationId` aproveitável nos fluxos oficiais. O adaptador de produção continua sem emitir `PASS` e `automaticMarkingReady` continua `false`.

## Ensaios com os dois aparelhos

| Cenário | Procedimento autorizado | Evidência a anotar |
|---|---|---|
| Pessoa presente no PC | Pelo menos dez tentativas com luz uniforme e depois variações de luz/óculos/distância | Aceitos, inconclusivos, recusados e duração |
| Pessoa presente no S24+ | Repetir em Wi-Fi e dados móveis, respeitando o acesso HTTPS autorizado | Navegador/Android, iluminação, duração e erros |
| Foto impressa/na tela | Apresentar somente sua própria imagem autorizada, sem outra pessoa atrás | Tentados e aceitos indevidamente, tipo de suporte |
| Vídeo gravado | Apresentar gravação própria, variando o lado sorteado | Tentados e aceitos indevidamente, condição do ensaio |
| Abandono/replay | Cancelar, ocultar aba, deixar expirar; repetir desafio consumido em ensaio técnico | Câmera encerrada, recusa central, ausência de ponto |

Não salvar rostos de terceiros para esses testes. Registrar resultados e configurações em relatório restrito, sem imagens/embeddings por padrão. A amostra acima serve para exploração inicial, **não** para afirmar taxas APCER/BPCER ou homologação.

Um navegador/câmera RGB não oferece, por si só, confiança de hardware contra câmera virtual, injeção sofisticada ou vídeo adaptado ao desafio. Ataques podem passar pelo classificador e pelo movimento. A instituição deve avaliar resultados e riscos, completar os testes e aprovar explicitamente qualquer futuro piloto. A etapa guiada foi implementada no web responsivo; sua incorporação ao aplicativo Flutter e às verificações oficiais continua pendente de validação.
