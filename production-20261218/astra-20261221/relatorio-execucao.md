# Relatório de execução — GPT-6.3 Astra ligado de verdade (2026-12-21)

Autorização: David, 2026-12-21 22:11 -03 ("execute o prompt, meu creditos no antigravity acabaram"),
22:12 -03 ("pode ligar a vm" / "vai ser necessário"), 22:19 -03 ("contiue e prossiga e me confirma").
Escopo somente esta frente; pausa geral Gaia continua para o resto. VM vm-a10-david ligada por ordem
de David e mantida ligada (não desligar sem ordem dele).

## Resumo aritmético das provas

- Chamadas Astra reais nesta execução: **5**
- Tokens totais: **1.163** (43 + 232 + 632 + 216 + 40)
- Custo estimado total: **US$ 0,0338** (preço oficial do 6.3 ainda não publicado;
  estimativa configurável US$ 9 entrada / US$ 45 saída por 1M, entre os vizinhos 6.2 e GPT-6)
- Nenhum loop, nenhuma massa: uma chamada/tarefa pequena por prova.

## PROVADO

### 1. Tela/modo 6.3 Astra da Pandora One respondendo de verdade
- Antes: modo Astra chamava Bedrock mantle (AWS) com tetos globais e caía para modelo local.
- Agora: `_astra_chat` em `/opt/pandora-one/current/app.py` chama o deployment Azure
  `gpt-6.3-astra` (Global Standard, pandora-astra-australiaeast) via Responses API,
  através do `gaia_model_router` (cota por usuário/plano + ledger no backend).
- Somente o modo `astra` usa Astra; chat comum não queima cota Astra.
- Prova PT: provider azure, model gpt-6.3-astra, resposta em português, 25+18=43 tokens,
  custo estimado US$ 0,001035, cota abatida 1/400 (studio), 4,65s, sem fallback.
- Prova EN: resposta em inglês pelo Astra, 23+17=40 tokens, US$ 0,000972.
- Fallback honesto provado (sintético, sem gastar chamada): provider local,
  model local-fallback, reason azure_error — nunca rotulado como Astra.
- Serviço pandora-one active; https://gaia.lamayoai.com/pandora-one 200; home 200.

### 2. OpenHands programando com Astra
- Roteador resolve requested_mode openhands/astra/video_director/video_review para
  `gpt-6.3-astra`; OpenHands usa esse caminho em geração, auto-correção e reparo.
- Prova: tarefa `astra-prova-soma` run 20261222T012759Z-2daa41, status passed,
  provider azure, model gpt-6.3-astra, arquivos soma.py + test_soma.py + README.md,
  teste exit 0, 232 tokens, custo estimado US$ 0,005652, 3,79s.
- Entrega: ZIP gerado (734 bytes) e projeto listado em Meus Projetos
  (list_user_runs, mesmo backend da área do cliente). Cota studio 1→2 de 400.
- Bloqueio de cota provado sem chamar Azure: free no limite de 10 total retorna
  QuotaExceeded com mensagem clara; ledger registra quota_blocked.

### 3. Astra diretor de vídeo + render real na A10 + entrega
- Diretor: Astra escreve roteiro falado, storyboard de 6 cenas, legendas e texto de tela
  (JSON), salvo em roteiro.txt + storyboard.json no workspace do projeto.
  Prova: 151+481=632 tokens, US$ 0,023004, sem fallback.
- Render: worker A10 vm-a10-david health 200 (NVIDIA A10-24Q, ffmpeg/edge-tts prontos).
  Vídeo run 20261222T013011Z-vid-aa8e8, passed/ready, 9:16, 1080x1920, 20,1s,
  voz pt-BR-FranciscaNeural, avatar female, legendas ligadas, render_ms 21.005,
  1.240.292 bytes, engine azure-a10-avatar-tts-ffmpeg.
- Revisão do diretor: Astra revisou metadados, 183+33=216 tokens, US$ 0,003132,
  texto de revisão gravado no run e exposto na visão pública (director/director_review).
- Arquivo verificado: download presigned baixado, SHA-256 confere, ffprobe H.264+AAC
  1080x1920, duração 20,08s, frame extraído. Meus Projetos lista vídeo + código passed.
- Custo VM do render: 21s a ~R$ 32,62/h ≈ R$ 0,19 (tempo total da prova 40s ≈ R$ 0,36),
  além de ~R$ 37/dia de discos/IP. VM segue ligada por ordem de David.

### Ledger/admin
- Ledger SQLite /var/lib/pandora-one/azure_usage.sqlite3: 113 chamadas totais;
  gpt-6.3-astra: 5 chamadas, 1.163 tokens, US$ 0,033795 estimados.
- Admin summary mostra astra_6_3_status active_azure_global_standard, by_model,
  by_plan, top_users, quota_blocks. Custo global é só alerta, nunca trava.

## APLICADO AGUARDANDO HOMOLOGAÇÃO VISUAL DE DAVID
- Aparência/badge do modo 6.3 na tela, player embutido do vídeo em Meus Projetos/área
  do cliente, qualidade visual do avatar e lip sync no vídeo de prova.
  David testa visualmente; nada disso foi declarado pronto por Muse.

## PARCIAL / NÃO PROVADO
- Lip sync e qualidade de avatar não foram avaliados visualmente por Muse
  (frame extraído e streams verificados; julgamento visual é de David).
- Streaming token a token do modo Astra: resposta chega inteira via Responses API
  e é entregue pelo on_chunk existente; streaming incremental não provado.
- Entrada imagem/áudio no modo Astra: não provada nesta execução.
- Preço oficial GPT-6.3: continua sem linha na tabela Azure OpenAI consultada;
  ledger usa estimativa US$ 9/US$ 45 por 1M, configurável por
  GAIA_ASTRA_PRICE_IN_PER_1M / GAIA_ASTRA_PRICE_OUT_PER_1M.

## BLOQUEADO
- Nada bloqueado nesta frente. Decisões que continuam de David: homologação visual,
  quando desligar a VM, merge da branch (sem merge/PR sem David).

## Commits, arquivos e backup
- Repo lamayo-auto-tech/Gaia-10.0, branch feat/gaia-lote-execucao-20261220:
  commit d874d3fba8d21369ca1661a523343fd6e71806b5 —
  production-20261218/astra-20261221/patch_astra.py (repo primeiro, deploy depois).
  Escrita via conector GitHub oficial com aprovação de David no card.
  Token direto deu 403 na escrita deste repo (não é acesso total).
- Deploy serializado na Pandora 3 via ponte aws-ops/SSM, backup antes:
  /root/backup-astra-20261222T012556Z (router, app, runner originais).
- Arquivos alterados em produção:
  /opt/pandora-one/current/gaia_model_router.py,
  /opt/pandora-one/current/app.py,
  /opt/gaia-developer/openhands_runner.py.
  Compile OK nos três, restart pandora-one, smoke home/Pandora One 200.
- Segredo: chave Azure continua só em /etc/pandora-one/azure.env no servidor;
  nenhum segredo em repo, log ou relatório. Endpoint/deployment não são segredo:
  pandora-astra-australiaeast, deployment gpt-6.3-astra, Responses API /openai/v1/responses.
- Preços, cotas canônicas, domínios, pagamentos e home 3D intocados.
  PT BRL/Mercado Pago e EN USD/Stripe inalterados. Pandora 3 não desligada.

## Próximo passo exato
David homologa visualmente: (1) modo 6.3 Astra na Pandora One, (2) vídeo de prova
20261222T013011Z-vid-aa8e8 em Meus Projetos/área do cliente com player, e diz se
mantém a VM ligada ou manda desligar. Merge da branch só com ordem dele.
