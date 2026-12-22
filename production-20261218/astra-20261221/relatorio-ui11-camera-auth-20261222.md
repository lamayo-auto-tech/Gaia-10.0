# UI11 câmera auth 401 — 2026-12-22

Print David 15:16 mobile: preview real da câmera abria, mas
“Perguntar ao Astra” retornava `Falha: HTTP 401`.

## Causa raiz

O chat (`app.js request()`) envia a sessão logada como
`Authorization: Bearer <sessionStorage gaia_session_token>` com
`credentials: same-origin`. A função inline `api()` das ferramentas Astra
(câmera/tool) não enviava nem o token nem credentials, então o gateway
respondia 401 mesmo com David logado.

Bloqueios seguintes na mesma rota, corrigidos juntos:

- Backend `do_POST allowed_paths` não listava `/v1/astra/camera` nem
  `/v1/astra/tool` (chamada autenticada cairia em 404).
- Gateway e backend limitavam o corpo a 32768 bytes fora das rotas
  listadas (frame real de câmera cairia em 400/413).

## Correção deployada

Backup: `/root/backup-ui11-camera-auth-20261222T182606Z`
(index.html, astra-tools.js, app.py, gateway.py).

- `api()` da câmera/tool reutiliza a mesma sessão do chat:
  `authHeaders()` com `gaia_session_token`, `credentials: same-origin`,
  `cache: no-store`, `redirect: error`.
- Polling de runs e botão “Gerar executável” do OpenHands receberam a
  mesma autenticação (mesmo defeito).
- Erro 401 em PT/EN com causa e próximo passo, sem “HTTP 401” seco:
  “Sua sessão logada não foi reconhecida na câmera. Próximo passo:
  recarregue esta página; se continuar, saia e entre novamente, depois
  toque em Perguntar ao Astra.” Erros 403/429/conexão também ganharam
  causa + próximo passo.
- Backend: `/v1/astra/camera` e `/v1/astra/tool` em `allowed_paths`;
  `max_body` câmera 8_000_000, tool 262_144.
- Gateway: `max_size` câmera 8_000_000, tool 262_144; demais limites
  intactos.
- Serviços reiniciados e ativos: `pandora-one`,
  `gaia-public-portal`, `gaia-portal-private-tls` (este último ainda
  tinha o gateway antigo em memória).

Patch: `patch_ui11_camera_auth.py` (idempotente, com backup e checks).

## Prova

- HTML servido: Pandora 200, `authHeaders` presente, token de sessão
  presente, mensagem PT de 401 presente; home 200.
- POST público sem login, corpo grande: 401 (gate de autenticação).
- POST autenticado de verdade, conta de prova temporária verificada
  criada só para a prova e apagada em seguida (restante 0; senha/token
  nunca impressos):
  - login 200, token presente;
  - frame PNG vermelho 512×512, JSON de 46.583 bytes (> limite antigo
    de 32.768) para `POST /api/pandora-one/astra/camera` com a mesma
    sessão do chat: **200**, resposta do Astra **“Vermelho”**,
    engine `gpt-6.3-astra-camera`, success true;
  - mesmo frame sem login: 401.
- VM Azure: não ligada; conferida `VM deallocated`.

Homologação final é na tela do David: recarregar o mobile, abrir a
câmera e tocar “Perguntar ao Astra”.

Commit: snapshot pronto (patch + este relatório, secret-scan limpo)
para `feat/gaia-lote-execucao-20261220`, sem merge. A escrita pelo
conector oficial do GitHub não foi executada: o card de aprovação
expirou sem resposta e a branch segue em `a79d152`. Reenviar o card
quando David aprovar.
