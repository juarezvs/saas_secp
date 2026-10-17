# Evidências de validação — 17/10/2026

Escopo: desenvolvimento na branch `feature/secp-face-engine-mobile`. Nenhuma produção publicada ou modalidade nova ativada.

## Executado

- `prisma validate` e geração do cliente: válidos.
- PostgreSQL 18 isolado, porta local 15442, sem volume/dados reais: as 120 migrations, incluindo as três aditivas desta branch, foram aplicadas com sucesso.
- Vitest, um worker: 44 testes passaram (domínio Face/Mobile, integração PostgreSQL com provas sintéticas, regras faciais/Totem existentes e visibilidade organizacional).
- Integração isolada: uma confirmação via adaptador oficial simulado, recibo idempotente, recusa de adulteração, área externa, concorrência sobre a mesma verificação, cadastro revogado e inativação organizacional. Esses testes **não** validam reconhecimento/PAD real nem substituem E2E físico.
- Python: 13 testes passaram, cobrindo qualidade/modelo, manifesto/digest, decodificação e limites, ausência de PAD, candidato PAD experimental que nunca autoriza, gateway restrito/rate limit e rastreamento/cooldown. Um aviso de depreciação do cliente HTTP de testes não afeta runtime.
- Flutter/Dart: seis testes de contrato/assinatura/HTTPS e fila/sincronização passaram. A fila foi testada para concorrência, liberação de espaço ocupado por recibos concluídos e recuperação de confirmação perdida. Análise estática passou sem problemas.
- Docker Linux/Python 3.12: imagens do motor e gateway construídas. Motor iniciou sem root com filesystem somente leitura, memória limitada, modelos YuNet/SFace reais conferidos por SHA-256. Frame JPEG vazio 640×480 retornou zero faces; latência reportada nesta amostra: 14,7 ms. `pad=unavailable`, `automaticMarkingReady=false`. Contêiner de smoke test encerrado após a verificação.
- Typecheck completo do SECP executado em contêiner de desenvolvimento separado no Ubuntu, com duas CPUs/6 GiB; sem build pesado na estação Windows. A passagem com motor, gateway, console, Leaflet, Totem e cliente gerado passou. Repetir para qualquer correção posterior de código TypeScript.

## Não executado / não comprovado

- Reconhecimento de pessoas reais, acurácia 1:1/1:N, APCER/BPCER ou resistência a ataques físicos.
- Captura real em câmeras/celulares, benchmark 1/2/4 rostos, cruzamentos, latência de marcação completa ou carga concorrente institucional.
- Build/teste nativo Android/Kotlin ou iOS/Swift, APK/IPA assinados ou publicação nas lojas/distribuição institucional.
- E2E público por DNS/TLS/NAT e homologação administrativa/jurídica/LGPD.
- Funcionamento offline completo, atestação de integridade e todas as telas/fluxos previstos no prompt master.

Não utilizar este relatório como termo de homologação. O estado de cada pendência consta em `03-homologacao-e-pendencias.md`.
