# Snapchat Ads — formato integrado no código1.4.0

Marketing API oficial acessível, com campanhas/ad squads/ads/creatives/media/targeting/measurement/monetary-values e hashes no [registro atual](CONTRACTS-ACCESS-2026-11-13.json). `web_view_existing_creative` exige conta ativa, criativo WEB_VIEW pertencente à conta, TOP_SNAP IMAGE/VIDEO READY e país/idade nativos. Campanha→squad→anúncio REMOTE_WEBPAGE são PAUSED. Cada envelope e resultado por item é validado; IDs conhecidos são reconhecidos antes da leitura posterior. Pausa começa pela raiz, retomada termina nela; orçamento de campanha/squad é confirmado.

Stats TOTAL tem janela UTC com fim exclusivo do dia seguinte; impressões, swipes e spend em micros são exatos. O campo normalizado clicks representa swipe-ups e a interface explica isso; não equivale a outro tipo de clique. Relatório sujeito a revisão. Descoberta autenticada de criativos/países e testes do worker/API/Chromium integrados. Não há upload/formatos adicionais nem homologação Ads real. [Escopo atual](../REPORTING-NATIVO.md).

---

As seções abaixo são histórico do bloqueio anterior, já resolvido.

# Snapchat Ads — bloqueio de contrato verificado em 12/11/2026

Estado: consulta autenticada da conta existente; publicador integrado e métricas pendentes. Nenhuma criação, upload, mudança de estado ou ativação foi executada nesta revisão.

[Documentação oficial de campanhas](https://developers.snap.com/api/marketing-api/Ads-API/campaigns) foi consultada por HTTPS, mantendo proxy e confiança TLS herdados. O proxy negou o túnel (`CONNECT 403`), antes de resposta do portal. URL e resultado estão no [registro de acesso](MICROSOFT-LINKEDIN-SNAPCHAT-EVIDENCE.json); nenhum hash de conteúdo foi inventado, pois a página não foi recebida.

Pendência externa específica: permitir `developers.snap.com` nas configurações de rede e revalidar o contrato oficial. Isso pode ser feito sem a conta pessoal do mantenedor ou tokens em chat. A existência do host `adsapi.snapchat.com` no gateway e do conector de conta não prova o contrato de campanhas.

A fonte completa deve estabelecer campanha → ad squad → criativo/anúncio, conta e organização autorizadas, objetivo e formato, moeda/escala/fuso/calendário, segmentação e recursos reais, criação desabilitada/pausada nos níveis necessários, e limites de mídia. O produto atual aceita somente PNG/JPEG; um formato de vídeo exige validação de conteúdo, duração/codec, upload e acompanhamento do processamento. Não representar imagem como vídeo nem reaproveitar payload Meta/Google.

Antes de habilitar publicação: registrar auth/scopes/versão, request/response schemas e sucesso semântico por item, erros/retry/idempotência/reconciliação documentados, etapas duráveis/receipts com incerteza, revisão/limites/aprovação e observação de estado. Relatórios devem preservar origem, conta/campanha, janela, moeda/fuso e completude. O suporte a um formato não equivale a todo Snapchat Ads. Homologação real depende da autorização e limites do usuário final; não foi realizada.
