# Evidências de validação — 17/10/2026

Escopo: desenvolvimento na branch `feature/secp-face-engine-mobile`. Nenhuma produção publicada ou modalidade nova ativada.

## Executado

- `prisma validate` e geração do cliente: válidos.
- PostgreSQL 18 isolado, porta local 15442, sem volume/dados reais: as 120 migrations, incluindo as três aditivas desta branch, foram aplicadas com sucesso.
- Vitest, um worker: 48 testes passaram (domínio Face/Mobile, integração PostgreSQL com provas sintéticas, RBAC dinâmico sem cache em operações sensíveis, regras faciais/Totem existentes e visibilidade organizacional).
- Integração isolada: uma confirmação via adaptador oficial simulado, recibo idempotente, recusa de adulteração, área externa, concorrência sobre a mesma verificação, cadastro revogado e inativação organizacional. Esses testes **não** validam reconhecimento/PAD real nem substituem E2E físico.
- Python: 13 testes passaram, cobrindo qualidade/modelo, manifesto/digest, decodificação e limites, ausência de PAD, candidato PAD experimental que nunca autoriza, gateway restrito/rate limit e rastreamento/cooldown. Um aviso de depreciação do cliente HTTP de testes não afeta runtime.
- Flutter/Dart: seis testes de contrato/assinatura/HTTPS e fila/sincronização passaram. A fila foi testada para concorrência, liberação de espaço ocupado por recibos concluídos e recuperação de confirmação perdida. Análise estática passou sem problemas.
- Docker Linux/Python 3.12: imagens do motor e gateway construídas. Motor iniciou sem root com filesystem somente leitura, memória limitada, modelos YuNet/SFace reais conferidos por SHA-256. Frame JPEG vazio 640×480 retornou zero faces; latência reportada nesta amostra: 14,7 ms. `pad=unavailable`, `automaticMarkingReady=false`. Contêiner de smoke test encerrado após a verificação.
- Typecheck completo do SECP executado em contêiner de desenvolvimento separado no Ubuntu, com duas CPUs/6 GiB; sem build pesado na estação Windows. As passagens com motor, gateway, console, Leaflet, Totem, cliente gerado e correções posteriores passaram.
- Build web otimizado do código-base `3a73ab8` passou: Next.js compilou e executou a checagem TypeScript/prerenderização em diretório isolado no Ubuntu. Correções posteriores de concorrência/RBAC foram validadas por typecheck e testes. A imagem de build não foi implantada em produção nem utilizada para substituir o localhost existente.
- Compose dos serviços novos validado com `config --quiet`; nenhum proxy público/TLS ou firewall foi iniciado/alterado.
- Smoke da imagem web no Ubuntu, em porta temporária vinculada a loopback e sem banco real: `/api/health` e `/login` responderam 200; `/api/mobile/v1/device` respondeu 403 com `MODALITY_NOT_RELEASED`. O contêiner foi removido ao final.
- Cache temporário do build removido exclusivamente pelos IDs privados descendentes do cache npm criado nesta execução; nenhum cache/imagem de produção foi selecionado. Espaço livre do Ubuntu retornou a aproximadamente 6,2 GiB. A imagem de validação ficou no diretório lógico de imagens de desenvolvimento, sem implantação.

Total automatizado nesta etapa: **67 testes** (48 TypeScript, 13 Python, 6 Dart). Esse total não inclui homologação física. O banco isolado de testes e o contêiner de smoke do motor foram encerrados/removidos após os ensaios.

## Não executado / não comprovado

- Reconhecimento de pessoas reais, acurácia 1:1/1:N, APCER/BPCER ou resistência a ataques físicos.
- Captura real em câmeras/celulares, benchmark 1/2/4 rostos, cruzamentos, latência de marcação completa ou carga concorrente institucional.
- Build/teste nativo Android/Kotlin ou iOS/Swift, APK/IPA assinados ou publicação nas lojas/distribuição institucional.
- E2E público por DNS/TLS/NAT e homologação administrativa/jurídica/LGPD.
- Funcionamento offline completo, atestação de integridade e todas as telas/fluxos previstos no prompt master.

Não utilizar este relatório como termo de homologação. O estado de cada pendência consta em `03-homologacao-e-pendencias.md`.

## Complemento — laboratório PC/S24+ (18/10/2026)

- Implementado o laboratório web responsivo de seis frames com desafio aleatório central e candidato PAD passivo; nenhuma autorização oficial é emitida. Flags do laboratório continuam desabilitadas por padrão.
- Python: **27 testes passaram** (incluem os 13 anteriores e 14 novos casos de desafio, ordem/tempo, replay, continuidade de rosto, recusa/inconclusão, autorização, expiração e limites). Os novos testes usam sinais sintéticos; não demonstram acurácia antifraude.
- TypeScript: **46 testes passaram**, incluindo cinco novos testes do endpoint do laboratório. Os sete testes de integração PostgreSQL ficaram explicitamente pulados nesta passagem; seu último resultado é o registrado acima, sem execução no banco real.
- ESLint dos arquivos TypeScript alterados passou. Smoke com YuNet/SFace/anti-spoof-mn3 reais na estação: frame vazio retornou `quality=false`, sem autorização. Não houve câmera ou rosto real no ensaio.
- Typecheck completo atualizado passou no contêiner temporário de desenvolvimento no Ubuntu (duas CPUs/6 GiB); o contêiner foi removido automaticamente. Nenhum build pesado foi executado no PC.
- Não foram publicados os arquivos novos no localhost nem em produção nesta etapa. Não houve nova migration/seed ou criação de banco para o laboratório. Roteiro e limites em `05-teste-presenca-pc-s24.md`.

## Publicação em desenvolvimento e APK — 18/10/2026

Esta etapa posterior publicou o laboratório, substituindo o estado de publicação descrito no complemento anterior. **Produção não foi alterada.**

- Backup do banco local criado antes da atualização: `secp-dev-before-pad-lab-20261018.dump`, 1.459.218.072 bytes, checksum salvo e catálogo `pg_restore --list` validado. As três migrations aditivas foram aplicadas no `secp_dev`, passando de 117 para 120 migrations concluídas; nenhum reset/seed global foi executado. Catálogo de permissões atualizado e perfil restrito `FACE_LAB_TESTER` atribuído somente a AM200401.
- Build web completo passou no Ubuntu, em contêiner isolado limitado a duas CPUs/6 GiB. Imagem publicada localmente: `secp-web:dev_20261018_pad_lab`, ID `sha256:7c58aaf8211e8aec8d6efe981778c72e6f6bd12c79132ff99d83213962406778`. A origem atrás de Docker/TLS foi corrigida e testada, preservando a recusa de origem estrangeira. Os arquivos web correspondem ao código do commit `6b2b967`; mudanças posteriores desta etapa foram do APK e documentação.
- Laboratório servido em `http://localhost:3000/face-mobile/teste-presenca` e, para o APK, `https://172.19.6.25:3443`. Motor privado real YuNet/SFace/anti-spoof-mn3 carregado, `automaticMarkingReady=false`. `SECP_FACE_MOBILE_V2=false` nos dois serviços web; nenhuma política oficial habilitada.
- Smoke de navegador nos dois endereços com sessão de teste curta de AM200401 e perfil restrito: página 200, desafio 200, frame vazio 200 com `INCONCLUSIVE`, `officialMarking=false`, API móvel oficial 403. **A sessão desse smoke foi assinada pelo harness de desenvolvimento; não é prova de login LDAP.** Login por credenciais do administrador local existente também passou por HTTPS, preservando a origem e chegando ao dashboard. Nenhuma senha foi alterada.
- Interface inspecionada em viewport móvel de 412×915. Os ensaios acima não usaram câmera ou rosto real. TLS com CA de desenvolvimento passou na verificação estrita do Python 3.14 (incluindo cadeia/hostname), e o endereço respondeu 200 via rede a partir do Ubuntu, com CA explícita. A CA adicional está somente no APK de depuração; nenhuma proteção TLS foi desativada no aplicativo.
- Vitest: **49 testes passaram e sete de integração ficaram explicitamente pulados** nesta passagem. Flutter: análise estática sem problemas e **sete testes passaram**. Os 27 testes Python registrados no complemento anterior continuam sendo a última passagem unitária do motor, que não mudou nesta etapa.
- APK ARM64 compilado com sucesso usando Flutter 3.47.7, SDK 36, Gradle 9.3.1, AGP 9.1.0 e NDK 28.2.13676358. `permission_handler` fixado em 12.0.1 para a plataforma Android deste build. Artefato: `outputs/mobile/secp-laboratorio-android-arm64.apk`; pacote `br.jus.trf1.secp.secp_mobile.lab`, versão `1.0.0-lab`, minSdk 28, targetSdk 36, depuração. É a edição WebView do laboratório autenticado, não o aplicativo institucional completo homologado.
- `apksigner verify` passou (assinatura v2). Manifesto final e conteúdo do ZIP conferidos: somente ABI `arm64-v8a`, classe `MainActivity` presente, câmera/rede permitidas, sem permissões de microfone, localização ou leitura/escrita de armazenamento externo. O certificado público incluído corresponde ao TLS publicado; token do motor e chave privada do servidor não constam no APK.
- APK final com **105.930.891 bytes**, fonte `3b1ae5c`, SHA-256 `3799488452d4cc77425c86b15f250da74806877c790122be6d5fc04498732400`. Download HTTP completo retornou 200 com MIME `application/vnd.android.package-archive` e checksum idêntico ao arquivo local. Metadados em `outputs/mobile/build-info.json`; a CA desta entrega vence em 17/11/2026 às 11h20 UTC.
- Contêineres temporários de build/Redis removidos; arquivos de exportação transferidos desta tarefa removidos no Ubuntu, preservando imagens de desenvolvimento, logs e todos os dados/imagens/backups de produção. Compiladores Kotlin ociosos e o ADB iniciado para verificação foram encerrados na estação.

Não houve aparelho conectado por ADB, instalação no S24+, teste físico da webcam, ensaio de ataque ou validação de precisão. Essas etapas permanecem para teste presencial. A edição Android institucional, atestação e operação offline continuam com as pendências documentadas; este APK não habilita essas modalidades.
