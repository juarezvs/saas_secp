# Agente Totem Facial 2.0

Executar em estação dedicada com câmera e HTTPS privado, após cadastro do totem e autorização/homologação. Nenhum agente é iniciado automaticamente nesta estação ou em produção.

Instalar `requirements.txt` em venv próprio (OpenCV com GUI para modo tela cheia; não misturar com o pacote headless do motor). Configuração protegida fora do Git: `{"secpUrl":"https://secp.institucional.example","token":"SEGREDO_RECEBIDO_NO_PROVISIONAMENTO","camera":0}`. Não usar o endereço ilustrativo em implantação.

`python agent.py --config /caminho/protegido/agent.json --fullscreen` abre a câmera e janela; ESC encerra. Sem `--fullscreen`, opera sem janela. Para serviço Ubuntu/Windows, usar conta dedicada e configuração acessível apenas a ela. Não registrar token ou frames. O agente solicita desafio ao SECP, captura JPEG, limita a três solicitações por segundo, descarta frames antigos e reconecta com backoff.

Estados individuais são retornados pelo backend. Verde e “ponto confirmado” aparecem apenas após gravação oficial; identificação sem PAD suficiente permanece em atenção. O nome público limita-se ao primeiro nome/nome social reduzido. Nenhum embedding chega ao agente. O backend aplica escopo ativo, política, prazo, sequência, replay, cooldown por pessoa e idempotência; Track ID não determina identidade.

`tracking.py` é rastreamento local por sobreposição com invalidação em oclusões/ambiguidade. Não é um reconhecedor nem garante continuidade de identidade em cruzamentos. Testes 1/2/4 faces reais, ambiente luminoso, oclusões, cruzamentos e ataques continuam obrigatórios antes do piloto. Não foi executada captura real de usuários nesta implementação.
