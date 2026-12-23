# Contador proprio de visitas do Gaia (2026-12-23)

Ordem do David: contador igual ao da Shezeni. Sem cookie, sem
terceiros, IP/UA nunca gravados; agregado diario em SQLite
(dia/pagina/idioma/origem/campanha/dispositivo, views + visitantes).
Visitante do dia = hash SHA-256 com salt aleatorio so em memoria do
gateway; hash de dedupe apagado apos 2 dias; bots excluidos.

## Arquitetura (producao Pandora 3)

- Trafego publico: nginx stream 443 -> API Gateway -> Lambda ->
  TLS privado (172.31.14.15:8444/8445) -> gateway.py
  (/opt/gaia-public-portal, servicos gaia-public-portal e
  gaia-portal-private-tls).
- `traffic_service.py` -> /opt/gaia-traffic/, servico systemd
  `gaia-traffic`, escuta so 127.0.0.1:8097, banco
  /var/lib/gaia-traffic/traffic.db (StateDirectory).
- `patch_gateway_traffic.py`: patch idempotente do gateway.py.
  Libera utm_source/utm_campaign nas paginas HTML (link de campanha
  nao retorna 400) e, apos GET 200 de pagina contada, dispara hit
  assincrono (thread, timeout 0,5s, erro ignorado) para o servico.
  Nao altera HTML/aparencia/home 3D/precos/pagamentos.
- Paginas contadas (servidas pelo gateway): /, /pandora-one,
  /cadastro.html, /cliente.html, /termos.html, /privacidade.html.
  /planos, /assinaturas, /tax e /contratar sao servidas pela Lambda
  e NAO sao contadas nesta etapa (exigiria mexer/publicar Lambda).
- Links de campanha: https://gaia.lamayoai.com/?utm_source=facebook&utm_campaign=<peca>

## Leitura da metrica

Local na Pandora 3 (ponte aws-ops/SSM ou SSH):
`curl -s "http://127.0.0.1:8097/summary?days=30"`
Health: `curl -s http://127.0.0.1:8097/healthz`
Sem exposicao publica do endpoint.

Visitas anteriores a instalacao nao sao recuperaveis pelo contador.

## Limitacao provada atras da Lambda (2026-12-23)

A Lambda entrega ao gateway User-Agent vazio, query vazia e IP dela
propria. Portanto: views por pagina/dia sao exatas; visitante unico,
origem/campanha (utm), dispositivo e idioma nao sao distinguiveis
nesta camada (visitors == views, source=direct, device=desktop,
lang=pt por padrao). Filtro de bot so atua quando um UA real chega.
Medir origem/visitante real exigiria beacon no navegador ou mexer
na Lambda, fora desta etapa.
