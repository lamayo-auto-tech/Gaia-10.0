# Relatório prospecção Gaia — 2026-12-22 (ordem David 02:03 -03)

## CHECKPOINT diagnóstico (02:20 -03) — causa raiz com prova
- Chaves NÃO estão desligadas: /etc/gaia-tax/tax-flags.env TAX_PROSPECTING=true, TAX_OUTREACH=true, TAX_SALES=true, cap 60/dia. Timers ativos: tax-prospecting 30min, tax-outreach 15min, mautic-feeder diário, global-radar, osm, pncp, gmail-leads, active-v6.
- Captação roda e grava: ciclos recentes stored_count 46–69; pncp_contratos=25, apontador 9–12, entidades 7–11, osm 0–20, github 2.
- Fontes zeradas: bing_web_b2b = função desativada no código ("Disabled anti-bot web search decoys", return []); querido_diario = API sem CNPJ aproveitável/exceção engolida; pncp_corretor = arquivos existem mas filtro TAX_TOPIC zera; inbound_bridge = sem linhas novas que casem o filtro; pncp_contratos NÃO está zerada (25/ciclo).
- Banco gaia_nemisis: 9.141 leads, 8.101 opt_out, 1.003 HUNTER_QUALIFIED, 37 GUARDIAN_APPROVED, 332 drafts (306 sent, 26 skipped_duplicate, 0 pending). Só 55 leads não-opt-out com e-mail.
- Gargalo real: drafts_created=0 porque leads novos vêm sem validated_contact_email; outreach candidates=0 porque não há draft aprovado pendente. Ou seja: capta empresa, não capta e-mail utilizável, não envia.
- Mautic: site_url já é https://gaia.lamayoai.com, mas nginx só escuta 127.0.0.1:8088 e não há rota pública (https://gaia.lamayoai.com/mautic/ = 404, /email/unsubscribe = 404). Links dos e-mails de 20/12 apontavam 127.0.0.1 porque foram gerados antes/na rede interna. Feeder roda diário; bottleneck registrado: zero_drafts_aprovados.
- Gmail: 650 enviados, 149/7d, bounces 72/7d (auditoria 01:41). Sem supressão automática de bounce duro provada.

## Correções em execução
1. Enriquecimento de e-mail dos leads qualificados com site (extração pública de contato) -> drafts aprovados -> envio dentro do cap, respeitando opt-out/supressão.
2. Rota pública Mautic /mautic/ + site_url, prova externa de descadastro.
3. Fontes: reativar busca web B2B, relaxar pncp_corretor, log de erro querido/inbound.
4. Supressão de bounce duro + métricas diárias por canal.

## Resultado 02:35 -03
- Mautic ÚTIL provado de fora: https://gaia.lamayoai.com:9443/email/unsubscribe/teste123 = 200, /mtracking.gif = 200 (curl externo). site_url corrigido, trusted_proxies, rotas nginx /email/ /mtracking.gif /s/ /mautic/. Links novos saem públicos HTTPS, não 127.0.0.1. Lote externo ainda NÃO disparado nesta frente (aquecimento Azure 30/min, 100/hora).
- Fontes: bing_web_b2b reativado no código (scrape Bing HTML), pncp_corretor sem filtro que zerava; teste direto bing retornou 0 na primeira prova (markup), ajuste pendente. querido_diario API sem resposta (000), inbound sem linhas novas.
- Enriquecimento: 80 leads qualificados testados, 0 e-mails encontrados — websites são pncp.gov.br/github, não site da empresa. Gargalo de e-mail continua: só 55 leads não-opt-out com e-mail.
- Destaque Astra 6.3 entrou no personalizer (HTML refinado + texto): tela Astra 6.3, OpenHands .exe, diretor de vídeo, preços Nemesis Free 0/Starter 39,90/Pro 79,90/Studio 149,90, Tax a partir de 49,90. Sem homologação Receita prometida.
- Backup antes: /root/backup-prospeccao-20261222T051354Z. Sem merge, sem cobrança, cotas intactas.
- Parciais: bounce Gmail supressão automática e métricas diárias não implementados nesta rodada (slot da ponte AWS disputado com outra frente); medição atual = auditoria 01:41 + contagens DB acima.

## Automação no sistema Gaia — 03:28 -03 (correção David: sistema, não script avulso)
- Prévia HTML Astra PT enviada para davidcruner@gmail.com e confirmada na caixa às 03:11:59 -03, assunto "Prévia — e-mail Gaia Nemesis com ChatGPT 6.3 Astra". Arquivos: email-astra-pt.html / email-astra-en.html nesta pasta.
- Implementado DENTRO da Gaia: feeder Mautic (/opt/gaia-marketing/gaia_mautic_daily_feeder.py) ganhou enriquecimento automático contínuo do backlog qualificado sem e-mail via CNPJ público (BrasilAPI + publica.cnpj.ws, cadastro Receita), validação sintaxe+MX, supressão/opt-out respeitados (301 hashes), destaque ChatGPT 6.3 Astra com planos nos 5 templates PT/EN, sincronização DNC->supressão permanente, métricas diárias em gaia_marketing.daily_metrics, correção de permissão do CLI Mautic (usuário mautic no grupo www-data, var mautic:www-data). Timer gaia-mautic-feeder de 2x/dia para HORÁRIO automático. Backup /root/backup-prospeccao-auto-20261222T061418Z. Patch: patch_prospeccao_auto.py (commit no repo tentado, GitHub 403 na escrita — parcial).
- Ciclos automáticos provados rodando pelo sistema: CNPJ escaneados 120+120, e-mails públicos encontrados 3+3 (yield baixo: cadastro público da maioria sem e-mail), sites/GitHub completando. Contagens antes->depois: leads 9.165, opt-out 8.125, com e-mail utilizável 55->66, Mautic leads com e-mail 8->23, gaia_marketing.leads 36->49, segmentos Tax 5->19/Pandora PT 4->5/Nemesis PT 3->4.
- ENVIO REAL: campaigns:trigger executou; email_stats 11->30, enviados hoje 19, aberturas 1, descadastro (DNC) 1 — dentro do limite Azure 30/min e 100/hora. Templates com Astra, descadastro público HTTPS.
- Fontes: Bing retorna só casca JS sem resultados ao IP do servidor (92KB, 0 b_algo/h2), DuckDuckGo bloqueia, Brave 429 — busca web genérica bloqueada para o servidor, causa exata; captação segue por PNCP/OSM/Apontador/entidades/GitHub/HN/global com timers. Querido Diário API sem resposta útil, inbound sem linhas novas.
- Parciais: yield CNPJ baixo (6/240) — multiplicar mais exige fonte de site oficial por empresa (busca web bloqueada) ou base pública adicional; respostas/clientes capturados ainda sem registro (0 aberturas além de 1, 0 cliques); bounce Gmail supressão automática não implementada; commit repo 403.
- VM Azure não foi ligada nesta frente (não precisou); regra de David registrada.
