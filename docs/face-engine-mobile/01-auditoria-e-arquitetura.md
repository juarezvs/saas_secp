# SECP Face Engine 2.0 e Mobile — auditoria e arquitetura

Branch: `feature/secp-face-engine-mobile`. Base: `ec6dee6`. Ambiente de produção não alterado.

## Auditoria inicial — 17/10/2026

O SECP usa Next.js 16, React 19, Auth.js com credenciais institucionais/LDAP e RBAC dinâmico, Prisma 7/PostgreSQL, Redis/BullMQ. Não foi encontrado provedor OIDC configurado. A sessão de navegador não é uma credencial móvel. Não há Flutter/Dart/ADB no PATH desta estação; há Python 3.14, Docker e Java. Não há ambiente macOS/Xcode disponível nesta estação.

Reutilizar `BiometriaFacialServidor`, `AmostraBiometricaFacial`, `SessaoCadastroFacial`, `AutorizacaoBiometricaMarcacao` e auditoria existente. Existem templates Human e proteção AES-GCM; templates SFace têm outro espaço vetorial e **não podem** substituir/comparar silenciosamente os existentes. A coexistência exige versão explícita e recadastro aprovado.

O fluxo legado recebe embeddings e atributos de qualidade do navegador (`validar-face-marcacao.action.ts`, `/api/totem/reconhecer`). Esses atributos não comprovam origem da câmera nem PAD. Não serão tratados como provas para as modalidades novas. Não alterar automaticamente a ativação do legado: qualquer substituição precisa de homologação e plano de migração.

O ingresso oficial é `criarMarcacaoBrutaService` + `processarMarcacaoBrutaService`. Este último já resolve servidor, fuso, jornada, referência operacional, sequência, homologação e recálculo. Face Engine, Totem e Mobile não escrevem diretamente em `Marcacao`, nem calculam saldo/tipo. Integrações Control iD/Henry/Intelbras/AFD e workers existentes ficam preservadas.

## Fronteiras

- Next.js: identidade funcional, permissões atualizadas, políticas versionadas, autorização administrativa, geofences, sessões/desafios, auditoria e adaptador de ingestão oficial.
- Face Engine privado: OpenCV CPU (YuNet/SFace), qualidade, templates com versão, comparação 1:1/1:N em escopo fornecido pelo SECP, PAD separado. Sem acesso ao PostgreSQL ou ingestão de ponto.
- Totem Agent: câmera, rastreamento temporário, presença/cooldown, frames limitados e diagnóstico; reconhecimento não é confirmação de marcação.
- Mobile Gateway: superfície pública restrita `/api/mobile/v1`, autenticação/dispositivo, limites e encaminhamento privado. Nunca expor Engine, DB ou Redis.
- Flutter: UI, captura iniciada pelo usuário, armazenamento protegido e tentativas assinadas; o servidor decide confirmação. Não guardar senha LDAP ou trajeto.

## Condições de liberação

Novas modalidades começam desabilitadas. Habilitar exige, cumulativamente: permissão dinâmica, instituição/unidade/servidor ativos, ato autorizador e vigência, relatório de homologação correspondente à versão do modelo/PAD/dispositivo, política aplicável e evidência suficiente. Uma flag de infraestrutura não substitui esses controles. PAD ausente/inconclusivo bloqueia confirmação automática.

Não haverá atalho que aceite `liveness=true`, similaridade, horário, matrícula, localização ou estado de dispositivo declarados pelo aplicativo como decisão do servidor. Chaves e evidências não aparecem em logs/relatórios. Offline é pendência até validação central, com idempotência e avaliação da política histórica e da situação atual.

## Licenças e dependências externas

Fontes primárias consultadas em 17/10/2026: [YuNet/MIT](https://github.com/opencv/opencv_zoo/blob/main/models/face_detection_yunet/LICENSE), [SFace/Apache-2.0](https://github.com/opencv/opencv_zoo/blob/main/models/face_recognition_sface/LICENSE), [Flutter/iOS](https://docs.flutter.dev/platform-integration/ios/setup), [OWASP MASVS](https://mas.owasp.org/MASVS/). Registrar SHA-256, origem, licença dos pesos e revisão em manifesto local antes de carregar cada modelo. A licença do framework não substitui a licença dos pesos. Nenhum modelo PAD foi homologado nesta auditoria. Não habilitar um substituto heurístico.

Também foi integrado, exclusivamente para avaliação, o classificador local [anti-spoof-mn3](https://github.com/openvinotoolkit/open_model_zoo/blob/master/models/public/anti-spoof-mn3/README.md), cujo modelo original é identificado como MIT pela documentação e [pelo fornecedor](https://www.intel.com/content/www/us/en/support/articles/000102082.html). O download valida tamanho e checksum SHA-384 publicado, preserva licença e registra SHA-256. O adaptador experimental usa RGB/NCHW e normalização por canal conforme o modelo original, mas **nunca retorna PASS**: pode recusar ou manter inconclusivo. Não se atribuem as métricas publicadas pelo fornecedor ao ambiente SECP.

## Validação e regressões obrigatórias

Testar isolamento institucional e inativação, revogação, replay, concorrência, geofence circular/polígono e incerteza, referência monotônica/reinício, modelos incompatíveis, PAD inconclusivo, sessão expirada, confirmação oficial, duplicidade e primeiro facial/botão (incluindo jornada noturna). Testes sintéticos não constituem homologação biométrica. Medir 1/2/4 faces e ataques reais em hardware autorizado. Registrar testes não executados como pendentes.

Não executar build pesado nesta estação, reset/seed global ou migração de produção. Validar alterações aditivas em banco isolado. Publicação pública depende de DNS/TLS/firewall institucionais; iOS depende de macOS/Xcode, dispositivos e assinatura. Esses requisitos não podem ser simulados como entregues.
