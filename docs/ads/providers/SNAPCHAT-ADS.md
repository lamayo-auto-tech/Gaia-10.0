# Snapchat Ads — bloqueio de contrato verificado em 12/11/2026

Estado: consulta autenticada da conta existente; publicador integrado e métricas pendentes. Nenhuma criação, upload, mudança de estado ou ativação foi executada nesta revisão.

[Documentação oficial de campanhas](https://developers.snap.com/api/marketing-api/Ads-API/campaigns) foi consultada por HTTPS, mantendo proxy e confiança TLS herdados. O proxy negou o túnel (`CONNECT 403`), antes de resposta do portal. URL e resultado estão no [registro de acesso](MICROSOFT-LINKEDIN-SNAPCHAT-EVIDENCE.json); nenhum hash de conteúdo foi inventado, pois a página não foi recebida.

Pendência externa específica: permitir `developers.snap.com` nas configurações de rede e revalidar o contrato oficial. Isso pode ser feito sem a conta pessoal do mantenedor ou tokens em chat. A existência do host `adsapi.snapchat.com` no gateway e do conector de conta não prova o contrato de campanhas.

A fonte completa deve estabelecer campanha → ad squad → criativo/anúncio, conta e organização autorizadas, objetivo e formato, moeda/escala/fuso/calendário, segmentação e recursos reais, criação desabilitada/pausada nos níveis necessários, e limites de mídia. O produto atual aceita somente PNG/JPEG; um formato de vídeo exige validação de conteúdo, duração/codec, upload e acompanhamento do processamento. Não representar imagem como vídeo nem reaproveitar payload Meta/Google.

Antes de habilitar publicação: registrar auth/scopes/versão, request/response schemas e sucesso semântico por item, erros/retry/idempotência/reconciliação documentados, etapas duráveis/receipts com incerteza, revisão/limites/aprovação e observação de estado. Relatórios devem preservar origem, conta/campanha, janela, moeda/fuso e completude. O suporte a um formato não equivale a todo Snapchat Ads. Homologação real depende da autorização e limites do usuário final; não foi realizada.
