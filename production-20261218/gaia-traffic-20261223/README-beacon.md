# Beacon contador Gaia (2026-12-23, escolha do David)

Beacon invisivel na FONTE das paginas: home /, /pandora-one,
/cadastro.html, /cliente.html, /termos.html, /privacidade.html.
Planos/assinaturas/tax/contratar sao Lambda: fora, sem publicar Lambda.

- gaia-traffic-beacon.js: sem cookie/terceiros/storage/IP; 1 hit por
  carregamento com pagina, utm/referrer (origem/campanha), idioma,
  dispositivo, webdriver e fingerprint SHA-256 (UA+tela+fuso) p/
  visitante unico aproximado do dia (hash com salt diario no servico).
- POST /api/public/traffic-beacon no gateway repassa whitelist ao
  contador local 127.0.0.1:8097; classificacao human/bot do servico v3.
- Contagem server-side GET desligada (sem duplicar); historico
  unknown atras da Lambda preservado.
- Leitura local: curl -s "http://127.0.0.1:8097/summary?days=30"
  today_by_kind.human = visitante humano real (JS executado).

Nota deploy: arquivo JS novo (/gaia-traffic-beacon.js) retorna 404
publico (allowlist da Lambda, sem publicar Lambda). Beacon vai
anexado ao gaia-lang-pref.js (rota existente) e as paginas carregam
/gaia-lang-pref.js?v=20261223b1. Gateway roda em dois processos TLS
(8444 tls_gateway + 8445 private_tls): reiniciar os dois.
