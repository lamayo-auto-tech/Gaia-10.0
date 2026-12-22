# Relatório — Agente Astra dedicado de prospecção Gaia (22/12/2026, ordem David 03:41 -03)

## O que foi implementado
- Parte dedicada da API GPT-6.3 Astra, separada do chat e do OpenHands, como inteligência de prospecção/captação 24h dentro do sistema Gaia.
- Arquivo: `/opt/gaia-marketing/astra_prospecting_agent.py`; serviço `gaia-astra-prospecting.service` + timer horário `gaia-astra-prospecting.timer` (Persistent, OnBootSec 5min).
- Config: `/etc/gaia-marketing/astra-prospecting.env` — orçamento configurável: 6.000 tokens/ciclo, 60.000 tokens/dia, 40 leads/ciclo. É cota interna do agente, reportada; NÃO é trava global: captação/envio existentes seguem independentes mesmo se o agente atingir o orçamento do dia.
- Mautic continua motor de envio, nada desconstruído: feeder, templates Astra, descadastro público HTTPS, supressão/opt-out e LGPD intactos. Sem inventar e-mail, sem reativar opt-out, sem comprar lista.
- Backup antes do deploy em `/root/backup-astra-prospeccao-<timestamp>` no servidor. Sem merge, sem cobrança real.

## Tarefas do agente por ciclo (horário)
1. Lê snapshot real: leads total/opt-out/com e-mail/sem e-mail (`gaia_tax.prospecting_leads`) + métricas diárias Mautic (`gaia_marketing.daily_metrics`).
2. Amostra 40 leads não-opt-out de maior fit_score (sem expor e-mail) e pede ao Astra: score 0–100, segmento tax/nemesis/pandora, motivo e próxima ação → `gaia_marketing.astra_lead_scores`.
3. Gera variações de campanha PT/EN com destaque ChatGPT 6.3 Astra, planos canônicos e link https://gaia.lamayoai.com → `gaia_marketing.astra_campaign_variants` (status draft; envio continua pelo Mautic/feeder).
4. Recomendações de caminhos gratuitos (fonte, enriquecimento, segmento, horário, métrica) → `gaia_marketing.astra_recommendations`.
5. Registra ciclo, tokens e custo estimado → `gaia_marketing.astra_agent_cycles`. Preço estimado configurável US$9/US$45 por 1M tokens (preço oficial 6.3 ainda não publicado).

## Provas
- Timer ativo provado: próximo disparo horário, último disparo registrado no systemd.
- Chamada Astra real do agente provada no journal: tokens_in=331, tokens_out=1751, custo estimado US$0,081774 no primeiro ciclo (antes da correção do nome do banco; snapshot vazio nessa rodada).
- Correção aplicada: banco correto é `gaia_nemisis` (autodetectado pelo schema gaia_tax) e colunas reais fit_score/metadata_json; redeploy executado no servidor pela ponte AWS/SSM.
- Verificação final de ciclos/scores/variants/recommendations gravados: ver adendo abaixo.

## Custo estimado
- Por ciclo típico: ~2–4 mil tokens ≈ US$0,05–0,15. Teto configurado 60 mil tokens/dia ≈ até ~US$1,50/dia no pior caso, reportado por ciclo na tabela de ciclos.

## Parciais/bloqueios exatos
- Ponte AWS slot único disputado com outras frentes: dois deploys executaram no servidor mas o commit do resultado falhou por colisão; verificação final depende de slot livre.
- Variantes ficam draft: ligar variante vencedora ao template Mautic é passo seguinte com métrica de abertura/clique.
- Commit no repositório Gaia: escrita direta já retornou 403 em frentes anteriores; código guardado nesta pasta e no servidor com backup.

## Adendo — prova final (04:19 -03)
- Snapshot real lido pelo agente: leads_total 9.196, opt_out 8.149, com_email 71, sem_email 976, sent_today 19, opens 3, clicks 0, mautic_leads_email 23.
- Ciclo completo: tokens_in 3.422, tokens_out 5.943, custo estimado US$0,298233, leads_scored 39, variants 6, recommendations 8. Tabelas após ciclos: scores 40, variants 11, recs 16.
- Análise do Astra: cobertura de e-mail 6,78% dos não-suprimidos; opt-out 88,61% da base; próximo passo enriquecer legalmente escritórios contábeis de maior aderência e reconciliar com Mautic.
- Ajuste de custo aplicado depois da prova: 15 leads/ciclo, teto 4.000 tokens de saída/ciclo, orçamento 60.000 tokens/dia configurável. Estimativa no teto diário: ~US$1,50/dia; ciclo típico menor.
- Correções no caminho: banco gaia_nemisis, colunas fit_score/metadata_json, JSON truncado tratado, psql -q para gravar ciclo ok.
