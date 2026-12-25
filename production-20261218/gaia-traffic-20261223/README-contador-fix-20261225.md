# Contador Gaia — identidade real e classificação (2026-12-25)

Ordem de David 2026-12-25 01:52 -03: "Resolve assim, sem tocar no
resto da Gaia", após apontar muita visualização e cadastro zero.

## Causa provada (investigação somente leitura)

- Incremento de +103 views a cada 30 min, 24h, inclusive de madrugada,
  com os mesmos valores por página (+49 home, +42 cliente, +6
  pandora-one, +6 cadastro em janelas consecutivas).
- Journal do gateway (40 min): 138 GETs contados = 103,5/30 min, um
  único IP de origem (o da Lambda), ciclos automáticos:
  a cada ~60s cliente.html → recuperar.html → / → /api/portal/resumo;
  a cada 5 min / → cliente.html → cadastro.html → pandora-one.
  Ou seja: monitoramento/robô, não gente. Humano/beacon hoje = 0.
- Por que "unknown" e não "bot": a Lambda customer-portal repassava
  só Origin/Authorization/Cookie ao gateway; User-Agent, Referer e IP
  original eram descartados nela. O gateway contava todo GET com UA
  vazio e IP da Lambda → classificação unknown, visitantes == views.
- Beacon humano funciona (42 views/25 visitantes acumulados, hits em
  24/12), mas ninguém executou JS hoje até a leitura: 0 humano.
- /cadastro.html: 21 views hoje são os mesmos ciclos automáticos
  (1 a cada 5 min); nenhum humano chegou ao cadastro hoje, por isso
  0 cadastro novo. Não é erro do fluxo de cadastro.

## Correção (só contador, nada do resto da Gaia)

1. Lambda repassa User-Agent, Referer, Accept-Language e
   X-Forwarded-For (IP original) ao gateway. Fail-open.
2. Gateway passa IP original + UA + Referer ao contador; GET com UA
   de navegador não conta server-side (quem conta o humano é o
   beacon JS, sem duplicar). Fail-open total.
3. Contador v4 classifica: human (beacon), googlebot, bot (outros
   robôs conhecidos), internal (monitor/readiness/uptime), unknown.
   IP/UA brutos nunca gravados: visitante = hash com salt diário
   rotativo, como antes.
4. Admin destaca "Gente de verdade hoje (humano/beacon)" e separa
   Googlebot/outros robôs/interno/desconhecido.

Sem tocar em página/visual/cadastro/pagamento/domínio, nada
existente removido, sem overlay, sem merge/PR, sem cobrança real.
Backup antes (contador + Lambda + gateway + admin), repo primeiro,
deploy serializado, backup F: depois. Homologação visual de David.
