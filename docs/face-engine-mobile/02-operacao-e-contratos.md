# Operação e contratos Face/Mobile v1

## Desenvolvimento isolado

Não executar seed global ou reset. Migração aditiva: `20261018010000_face_mobile_foundation`. Primeiro validar em banco isolado, depois produzir backup antes de qualquer aplicação no desenvolvimento compartilhado. Produção exige o procedimento de implantação já adotado pelo SECP, backup verificável e liberação explícita. Desligar serviços novos e definir `SECP_FACE_MOBILE_V2=false` é o rollback funcional; **não excluir tabelas ou versões históricas**.

Catálogo de permissões: `npx tsx scripts/seed-face-mobile-permissions.ts`. Esse script só cria permissões ausentes; não atribui perfis, não habilita modalidades e não importa dados de demonstração. Conceder as permissões necessárias pelo RBAC existente. Consultas respeitam a visibilidade organizacional, inclusive descendentes de unidades inativas.

Telas: `/face-mobile` (administração) e `/face-mobile/minha-biometria` (própria captura). Acesso depende das permissões novas, inclusive no catálogo de menus. Cadastro legado e leitores externos continuam nos caminhos anteriores.

## Serviços privados

1. Python 3.12+; instalar o projeto `services/face-engine` ou construir seu Dockerfile.
2. Executar `python services/face-engine/download_models.py`. Revisão do OpenCV Zoo e SHA-256 são fixos; pesos ficam fora do Git. Preservar arquivos de licença distribuídos junto aos modelos.
3. Configurar `FACE_ENGINE_TOKEN` e `FACE_MODEL_MANIFEST` no motor; `FACE_ENGINE_URL` e o mesmo token no web. Usar tokens aleatórios distintos do gateway, segredos fora do Git e rede privada. Sem modelos, o serviço informa indisponibilidade. Sem PAD homologado, a captura não identifica/autentica ninguém automaticamente.
4. Gateway usa `MOBILE_GATEWAY_INTERNAL_TOKEN`, `SECP_INTERNAL_URL` e Redis privado exclusivo ou prefixos próprios. Configurar o mesmo token interno no web. O motor não recebe credenciais do banco e o gateway não recebe chave de templates.
5. Compose opt-in: `docker/face-mobile/compose.yaml`. Perfis `face-mobile` e, separadamente, `face-mobile-publication`. Não iniciar automaticamente ao subir o SECP. Configurar tokens pelo ambiente privado; `docker compose ... config --quiet` valida sem imprimir segredos.

O runtime do motor limita inferência concorrente; 429 manda descartar o frame antigo. Uvicorn usa um processo para não duplicar os modelos. OpenCV usa uma thread. Não registrar imagens, embeddings, senha, bearer ou corpo de requisições em logs.

Para avaliação separada do candidato PAD, `download_models.py --with-pad-candidate` também prepara anti-spoof-mn3 com checksum publicado e licença. `FACE_PAD_EXPERIMENTAL=true` carrega esse classificador; seu adaptador nunca emite `PASS`, portanto essa variável não habilita nenhuma modalidade. O modelo continua sujeito à calibração, ataques e homologação institucional.

Laboratório guiado separado: `/face-mobile/teste-presenca`, API web autenticada `/api/face-mobile/pad-lab`, endpoints privados `/v1/pad-lab/start` e `/v1/pad-lab/frame`. Exige as flags independentes `SECP_PAD_LAB_ENABLED=true` no web e `FACE_PAD_LAB_ENABLED=true` no motor, além do classificador experimental. Não cria credenciais de marcação nem templates e não exige habilitar modalidades oficiais. Preparação, limiares experimentais e roteiro PC/S24+ em `05-teste-presenca-pc-s24.md`.

## Superfície móvel

Somente `/api/mobile/v1/` no gateway público. O web privado exige `X-Secp-Gateway`, token opaco móvel e a identidade funcional atual. O proxy web permite chegar a essas rotas sem cookie Auth.js; isso **não** dispensa o gateway nem a autenticação dos handlers.

| Operação | Método / caminho relativo | Resultado |
|---|---|---|
| Login institucional/vinculação | POST `auth/login` | Tokens curtos, dispositivo pendente, âncora temporal |
| Renovação com rotação | POST `auth/refresh` | Novos tokens; replay do refresh anterior revoga sessão |
| Encerrar sessão | POST `auth/logout` | Revogação central |
| Situação do aparelho | GET `device` | Estado/prazo, sem chave privada |
| Preparação | GET `bootstrap` | Identidade própria, política, áreas, estado biométrico, horário central |
| Desafio | POST `verification/start` | Nonce com prazo e identidade/dispositivo vinculados |
| Captura ao vivo | POST `verification/complete` | Decisão central; nunca confiar em embedding recebido do app |
| Tentativa online | POST `events` | Envelope P-256 e recibo oficial ou estado pendente/recusado |
| Lote/reconciliação | POST `sync` | Até 25 eventos, resposta individual e idempotente |
| Sincronizações | GET `events?cursor=UUID` | Até 50 recibos por página, somente do dispositivo |
| Marcações | GET `marks` | Últimas 100 próprias |
| Espelho | GET `espelho` | Últimos 62 dias apurados, permissão própria do SECP |
| Notificações | GET `notifications` | Contexto próprio, sem assumir perfil administrativo no celular |

Contratos executáveis: `src/modules/face-mobile/domain/contracts.ts`; JSON estrito rejeita matrícula/tipo de marcação inseridos no envelope. Assinatura ECDSA P-256/SHA-256 sobre JSON canônico sem `signature`, codificação P1363 de 64 bytes/base64url. Chaves públicas em SPKI PEM, privadas permanecem no Keystore/Secure Enclave. UTC ISO 8601 no transporte; apresentação deve respeitar o fuso funcional. A assinatura não comprova GPS, presença nem horário.

O evento é idempotente por UUID e hash. Reutilização da verificação é bloqueada atomicamente. Só `processarMarcacaoBrutaService` confirma ponto. Estados `REVIEW`, `REJECTED`, `TEMPORARY_ERROR` não significam marcação confirmada. Retentativa de serviço indisponível preserva a mesma identidade de evento bruto. Falha entre gravação oficial e recibo exige reconciliação pela mesma chave, nunca gerar outro UUID para mascarar a tentativa anterior.

## DNS, NAT, TLS e publicação — roteiro para NUTEC

Não executar comandos de firewall automaticamente. Definir o DNS institucional real (o hostname do exemplo é deliberadamente inválido), IP público escolhido, destino privado e certificado válido. Um IP e porta 443 atendem à topologia; o segundo IP só deve ser usado após desenhar a redundância efetiva.

Confirmar que a sub-rede Docker sugerida não colide com redes institucionais. No arquivo nginx, ajustar `server_name`; instalar cadeia e chave em `docker/face-mobile/tls` com acesso mínimo. Esse diretório fica fora do Git. Configurar NAT somente TCP/443 para o reverse proxy. Não publicar 5432/6432/6379/8042 nem portas administrativas do SECP.

O nginx sobrescreve IP encaminhado e o gateway confia exclusivamente no IP privado do proxy configurado em `--forwarded-allow-ips`. Não usar `*`. Redis indisponível bloqueia o gateway; não desabilitar limites como contingência. Fazer testes externos de certificado, hostname, expiração, rotas desconhecidas (404), autenticação ausente (401/403), limites (429), replay e acesso a serviços internos (bloqueado).

Monitorar `/health/live` internamente, decisões/rejeições, disponibilidade de Redis/Engine, memória, CPU, latência e crescimento de pendências. Fazer backup criptografado do banco e chaves sob gestão institucional; manter duas cópias conforme política operacional, removendo antigas apenas após validar a nova. Nenhum backup de produção foi criado/removido por esta implementação.

## Contingência

Sem câmera/PAD/modelo, não confirmar automaticamente. Sem GPS confiável, tratar como inconclusivo. Sem rede, o aplicativo não habilita captura offline não homologada. Uma tentativa online já assinada pode permanecer protegida para reconciliação. Usar os meios institucionais existentes para correção/justificação, sem alterar data silenciosamente ou abrir período homologado.
