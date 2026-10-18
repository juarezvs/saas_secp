# Homologação, evidências e trabalho restante

Este documento distingue implementação, teste automatizado, teste físico e autorização. **O conjunto ainda não pode ser declarado 100% operacional ou apto à produção.** Nenhuma flag, referência textual, comparação sintética ou teste de frame vazio equivale à homologação.

## Implementado nesta branch

- Motor privado FastAPI/OpenCV CPU, carregamento único, verificação de versão/SHA/licença, limites de imagem e concorrência, alinhamento/embedding SFace, comparação 1:1 e 1:N, qualidade e interface de PAD. O PAD padrão é indisponível e recusa autorização automática.
- Migrações aditivas para políticas, dispositivos, sessões, perímetros/versionamento, templates, verificações, eventos, totens e histórico. Templates v2 não sobrescrevem Human. Índice parcial impede dois cadastros atuais por servidor/modelo.
- Políticas e autorização central, RBAC dinâmico, órgãos/unidades ativos, revogação, cripto P-256, desafio vinculado, ingestão oficial, recibos e classificação dos eventos. Apenas o adaptador oficial determina sequência e saldo.
- Gateway com rotas permitidas, limites em Redis, proteção de cabeçalhos e superfície restrita; exemplos de TLS, NAT e proxy sem executar mudanças de rede.
- Console web, mapa Leaflet/perímetros, captura própria, captura assistida com reautenticação do operador e aprovação independente, cadastro/revogação e fila de eventos.
- Cliente Flutter Android/iOS, credenciais institucionais sem senha persistida, chaves nativas protegidas, captura e localização sob ação do usuário, fila protegida, sincronização manual/ao retomar com backoff, consultas próprias e estados distintos. Captura offline automática permanece indisponível.
- Agente Totem com protocolo de desafio/seqüência, câmera, limite de FPS, rastreamento temporário, feedback individual, reconexão e cooldown central. Não foi iniciado em câmera real nesta estação.
- Laboratório web responsivo de presença para PC Windows/Samsung S24+: seis frames, desafio aleatório central, continuidade facial e classificador passivo local. Sessões efêmeras, limitadas e vinculadas ao usuário, sem cadastro ou marcação oficial. Padrão desabilitado; roteiro em `05-teste-presenca-pc-s24.md`.

## Condições externas ainda não satisfeitas

| Condição | Evidência exigida | Efeito atual |
|---|---|---|
| PAD licenciado e validado | Proveniência/pesos, implementação do adaptador, resultados independentes | Motor mantém `INCONCLUSIVE`; políticas não podem ser habilitadas |
| Autorização normativa | Ato/base legal, universo funcional, vigência e responsável | Novas modalidades desabilitadas |
| Homologação biométrica | Ensaios legítimos e ataques, limiares 1:1/1:N, condições de captura | Sem promessa de precisão, antifraude ou capacidade simultânea |
| Celulares/câmeras autorizados | Matriz de modelos, sistema operacional, Keystore/Secure Enclave, ensaios físicos | Código nativo não homologado em aparelhos |
| Compilação/distribuição iOS | macOS/Xcode, assinatura/provisionamento e dispositivos institucionais | Não há IPA entregue/validado |
| Publicação externa | DNS real, certificado, decisão de NAT/firewall, teste externo | Nenhuma publicação de produção/internet realizada |

## Engenharia que ainda precisa ser concluída antes de piloto

Não confundir estas pendências de implementação com as condições externas acima:

1. Calibrar/validar o candidato PAD e desafio do laboratório com ataques reais, versionar e integrar o adaptador homologado aos fluxos oficiais. O laboratório experimental não é um detector antifraude homologado e não autoriza marcação.
2. Completar cadastro guiado com múltiplas poses/amostras e reautenticação do autocadastro, consolidar qualidade entre amostras e fluxo integral de recadastro/recusa/comprovante. A captura v2 atual é uma amostra e permanece bloqueada para ativação.
3. Implementar verificação central homologada de integridade do aplicativo/aparelho, material local mínimo e inferência/PAD offline antes de emitir qualquer autorização offline. Não basta assinar dados declarados pelo celular.
4. Completar autorização temporal offline após reinício, sincronização de evidências locais, conflitos históricos e fluxo administrativo de análise com trilha e reprocessamento. A fila atual permite reconciliação de tentativas online assinadas; não é validação biométrica offline completa.
5. Completar editor de políticas por categoria/dispositivo/servidor/local temporário, ativação controlada, aprovação/recusa nas telas, relatórios autorizados, retenção/chaves e fluxo de revisão. Algumas operações administrativas já existem na API, mas ainda não têm todo o fluxo na interface.
6. Completar monitoramento/diagnóstico detalhado do Totem, persistência de câmera e medições por etapa; validar cruzamentos e identidade entre frames. O rastreador não comprova identidade.
7. Consolidar a política nova de primeiro facial/demais botão com os testes de jornada noturna. A modalidade legada foi preservada, não substituída automaticamente. Na migração por unidade, impedir uso dos endpoints legados como alternativa para contornar as novas exigências de PAD/política; essa transição ainda precisa de implementação e regressão.
8. Compilar e testar APK/IPA com bibliotecas e canais nativos reais, incluindo suspensão/fechamento/reinício, notificações, bateria e capacidade de armazenamento. Testes Dart não validam Kotlin/Swift nem plugins em aparelhos.
9. Completar segurança observável (métricas por etapa, painel de auditoria/ocorrências, rotação/retensão) e executar regressão integrada do SECP e testes de carga.

## Plano de ensaios presenciais

Separar participantes autorizados, ambientes e dados de treinamento/calibração/validação. Não coletar imagens de terceiros, não manter fotos por padrão, controlar acesso e prazo de eliminação. Não exportar embeddings em relatório.

| Grupo | Casos mínimos | Resultado a registrar |
|---|---|---|
| Legítimos | Iluminação baixa/normal/forte; óculos; diferentes alturas/distâncias; 1/2/4 rostos | Aceitação/rejeição, latência, qualidade, PAD, limitações |
| Apresentação | Foto impressa; foto no celular/monitor; vídeo gravado/repetido; máscara disponível | Ataques tentados/aceitos, APCER e condições |
| Injeção/replay | Webcam virtual, troca de frames, reenvio de nonce/captura/token/evento, adulteração de matrícula | Decisão central e evidência de recusa; sem gravação indevida |
| Totem | Oclusões, cruzamentos, permanência, saída/retorno, troca de pessoa, reconexão | Estados independentes, cooldown e uma confirmação por evento |
| Geolocalização | Centro, fora, borda, baixa precisão, fix antigo, mock GPS, local alterado | Dentro/fora/inconclusivo/adulterado, versão aplicável |
| Mobile | Baixo/médio/alto Android e iPhone; Wi-Fi/dados/sem rede; relógio alterado; reinício | Segurança do armazenamento/chave, consumo, pendências e recibos |
| Integração | Dia noturno, limite/duplicidade, período homologado, servidor/órgão/unidade inativos | Regras oficiais preservadas e nenhum ponto duplicado |

`services/face-engine/benchmark.py` mede capturas autorizadas reais com 1/2/4 faces e se recusa a registrar cenário cujo número de rostos não corresponde. As capturas não acompanham o repositório. Não foi executado benchmark de faces reais nesta entrega. O teste de runtime com frame vazio comprova carregamento/inferência, não desempenho de identificação em pessoas.

## Critério de liberação

Concluir engenharia pendente, repetir testes, analisar riscos residuais/LGPD com a instituição, obter ato e relatório, autorizar piloto limitado por unidade e acompanhar indicadores antes de ampliar. Nunca converter automaticamente uma referência preenchida no formulário em liberação normativa. Não ativar em massa por seed. Manter leitor/mecanismo institucional existente como contingência.
