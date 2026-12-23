# Contador proprio de visitas do Gaia — v3 human/bot (2026-12-23)

Ordem do David 12:28 -03: distinguir visitante real de bot/monitoramento.

## O que muda na v3

- Classificacao por hit: `human` (UA de navegador), `bot` (UA conhecido
  de crawler/ferramenta: Googlebot, GPTBot, curl, headless...),
  `internal` (monitoramento conhecido: UptimeRobot, healthcheck... ou
  loopback) e `unknown` (sem UA).
- Visitante unico aproximado do dia = SHA-256(salt diario rotativo |
  IP | UA). Salt aleatorio por dia em arquivo 0600 ao lado do banco,
  apagado apos 2 dias. IP/UA puros nunca gravados nem logados; vao do
  gateway somente ao servico local 127.0.0.1:8097.
- Origem por referrer/utm quando disponivel (google, facebook,
  instagram, linkedin, direct, internal...).
- Resumo com `by_kind` e `today_by_kind` (views+visitantes por tipo).
- Migracao v2->v3 preserva historico: linhas antigas viram `unknown`.

## Limitacao provada atras da Lambda (continua)

A Lambda entrega ao gateway User-Agent vazio, query vazia, referrer
vazio e IP dela propria (provado 2026-12-23). Logo, o trafego publico
atual cai em `unknown`: nao e provavel humano nem bot nessa camada, e
visitante unico/origem/dispositivo nao sao distinguiveis
(visitors == views em unknown). A classificacao human/bot/internal
atua assim que um UA real chega ao gateway.

Provar humano de verdade no trafego publico exige uma destas rotas,
fora desta etapa (sem overlay, sem publicar Lambda $LATEST):
1. beacon no navegador adicionado na FONTE das paginas (HTML/JS de
   origem, nao injecao em runtime pelo gateway); o servico v3 ja
   aceita payload `beacon` com fingerprint/webdriver; ou
2. Lambda passar a repassar User-Agent/X-Forwarded-For/Referer
   (exige publicar Lambda, ordem separada do David).

## Paginas contadas

`/`, `/pandora-one`, `/cadastro.html`, `/cliente.html`, `/termos.html`,
`/privacidade.html`. `/planos`, `/assinaturas`, `/tax`, `/contratar`
sao da Lambda e nao sao contadas (sem publicar Lambda).

## Leitura

Local na Pandora 3: `curl -s "http://127.0.0.1:8097/summary?days=30"`
Health: `curl -s http://127.0.0.1:8097/healthz` (version 3)
Sem exposicao publica. Nao altera aparencia/home 3D/precos/pagamentos.
