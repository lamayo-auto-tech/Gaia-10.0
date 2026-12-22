# UI9 + executáveis reais — 2026-12-22

Causa raiz 404: três whitelists — gateway local, Lambda portal (API Gateway) e
rota relativa errada no JS. Rota pública real: `/api/pandora-one/astra/tool` e
`/api/pandora-one/astra/camera`. Câmera também bloqueada por
`Permissions-Policy: camera=()` no gateway e na Lambda → `camera=(self)`.

- Seletor executável compacto 172px/38px alinhado, labels Mobile · APK Android
  e macOS · .app, erro PT com causa/próximo passo (404/401/429/servidor).
- Câmera restaurada só ela no composer, classe `tool-button` igual
  anexo/Projetos/Voz; executável continua na tela OpenHands.
- Mobile ui9: sem overflow-x, tabelas com rolagem própria, imagens/pre
  responsivos, composer/conversa mobile sem zoom desktop.
- Identidade Astra no system prompt: nunca negar ser Astra, ferramentas reais
  imagem/vídeo/programa/.exe/APK/.app/câmera/anexos declaradas.
- Mobile real: `platform_builders.build_apk` — APK Android instalável assinado
  (assinatura direta, fora da Play Store; loja exige conta desenvolvedor).
  Prova: Gaia-Prova.apk 12.746 bytes, `file` = Android package com Signing
  Block, apksigner verify OK no build.
- macOS real: `.app` com binário Mach-O universal arm64+amd64 (fat
  `cafebabe`, 10.265.808 bytes), sem assinatura Apple/notarização — Gatekeeper
  pode pedir permitir desenvolvedor não identificado.
- Windows: .exe real já provado via Azure A10 (10,84 MB no print de David).
- Backend: pedido mobile/mac gera index.html único e watcher compila artefato
  real no workspace do run, grava `artifact_info` + `files_changed`.

Pendente de prova final: rota pública pós-Lambda (401 sem login, não 404),
clique Mobile/Windows logado e homologação visual mobile de David.
