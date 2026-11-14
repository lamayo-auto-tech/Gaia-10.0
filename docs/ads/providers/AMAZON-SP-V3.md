# Amazon SPv3 — atualização do reporting no código1.4.0

Fontes oficiais completas de reporting/campaign columns/profiles obtidas após resolução do domínio, com hashes no [registro atual](CONTRACTS-ACCESS-2026-11-13.json). A limitação histórica de unidade/fuso descrita abaixo foi resolvida: o pedido agora usa somente groupBy campaign, inclui campaignBudgetCurrencyCode e soma cost decimal de cliques exatamente em micros; fuso vem do perfil selecionado. Valida moeda explícita, metadados, campaign/date e inteiros lexicais, sem misturar granularidades. Dados sujeitos a revisão, complete=false; ausência de resposta não vira custo zero.

Formato Sponsored Products manual, controles e recursos existentes do perfil permanecem. A coleta segue assíncrona, com ticket durável e sem nova submissão implícita após upgrade. Reportingv3 tem depreciação futura anunciada para30/06/2027; migração para Ads Reportingv1 exige contrato separado. Sem homologação real. [Escopo atual](../REPORTING-NATIVO.md).

---

Histórico da implementação e das limitações documentais anteriores:

# Amazon Ads — Sponsored Products v3

Verificado em 13/11/2026. ID do plano: ADS-AMZ-01 / BASE-02. Estado: adaptador nativo de Sponsored Products v3 implementado, com transporte controlado em testes. Formato: `sponsored_products_manual`. Homologação externa não realizada. Consulta de perfis não equivale a criação/publicação de anúncios.

## Fontes e bloqueio observado

- [Coleção oficial Amazon Ads API](https://github.com/amzn/ads-advanced-tools-docs/blob/d0a0dd97c924712cca6eb3f87a4b2916b7354c7a/postman/Amazon_Ads_API.postman_collection.json), commit `d0a0dd97c924712cca6eb3f87a4b2916b7354c7a`.
- SHA-256 do arquivo consultado: `3e8188e69f603d5dc68bc63038f798ab2f40cbc310fa3ab22d9fd0876c783f37`.
- [Guia oficial de migração SP v3](https://github.com/amzn/ads-advanced-tools-docs/blob/d0a0dd97c924712cca6eb3f87a4b2916b7354c7a/unified-campaign-management-migration-skills/skills/unified-sp-migration/SKILL.md), SHA-256 `5afe59d294346c9159c51536418c797bce2300702fa2b1f4cc451e27167efcdb`. Os trechos referentes à API SP v3 demonstram os campos de ad groups/product ads/keywords, valores de estado incluindo `PAUSED`, identidade por perfil e o envelope de resposta por recurso. Os exemplos da API unificada no mesmo arquivo não são usados como payload SP v3.
- `git ls-remote https://github.com/amzn/ads-advanced-tools-docs.git HEAD` confirmou esse commit como HEAD na consulta. Download GitHub ocorreu com TLS verificado.
- Consulta a `https://advertising.amazon.com/API/docs/en-us/sponsored-products/3-0/openapi` falhou no proxy com HTTP 403 durante CONNECT. O host do centro de documentação não está acessível neste ambiente. Não foi recebida resposta do serviço Amazon; esse resultado não estabelece ausência de credencial ou negativa do provedor à conta final.
- A própria README oficial qualifica o repositório como recursos suplementares da documentação completa. A coleção Postman contém exemplos, não substitui todos os schemas obrigatórios, semântica de erro/retry, permissões e constraints.

## Contrato demonstrado pela coleção

O produto escolhido é Sponsored Products v3. Não misturar com Sponsored Brands, DSP ou a coleção `Amazon_Ads_Unified_API.postman_collection.json`.

| Operação               | Método/path               | Contrato de referência                                                                                       |
| ---------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Listar campanhas SP    | POST `/sp/campaigns/list` | `maxResults`, `stateFilter` e paginação a confirmar no schema completo                                       |
| Criar campanhas SP     | POST `/sp/campaigns`      | Envelope `campaigns`; nome, targetingType, state, startDate/endDate, dynamicBidding, orçamento DAILY decimal |
| Criar/alterar grupos   | POST/PUT `/sp/adGroups`   | `adGroups`; campaignId, nome, defaultBid decimal e estado                                                    |
| Criar/alterar anúncios | POST/PUT `/sp/productAds` | `productAds`; campaignId/adGroupId, ASIN/SKU selecionados, estado                                            |
| Criar/alterar palavras | POST/PUT `/sp/keywords`   | `keywords`; campaignId/adGroupId, keywordText, matchType, bid decimal e estado                               |

Headers demonstrados: `Authorization: Bearer …`, `Amazon-Advertising-API-ClientId`, `Amazon-Advertising-API-Scope: profileId`, `Accept` e `Content-Type: application/vnd.spCampaign.v3+json`; a criação também apresenta `Prefer: return=representation`. A API unificada usa outra identidade e não autoriza substituir scope por `Amazon-Ads-AccountId` nesta API SP v3.

A região determina o host; profileId é string da conta/perfil observado e não deve passar por Number. O orçamento de SP usa valor decimal em moeda da conta, e não micros Google/Pinterest. Datas seguem o calendário/fuso documentado da conta, não uma conversão implícita UTC. Um exemplo Postman de campanha ENABLED não autoriza omitir estado ou afirmar que a criação será pausada.

## Implementação e verificações internas

`server/src/adapters/providers/amazon-publisher.ts` implementa o contrato `NativePublisher`. A entrada permite somente `provider`, `format`, `accountId`, `name`, `currency` e `configuration`. A configuração contém região, datas de calendário, orçamento diário decimal, nome/lance do grupo, produto selecionado e uma a vinte palavras-chave. Orçamento e lances são strings decimais; a reserva nominal em unidades menores é derivada com BigInt antes da conversão limitada para números JSON. IDs de perfil e recursos permanecem strings.

O preflight consulta `/v2/profiles` no host da região configurada, exige o perfil, moeda, fuso e tipo seller/vendor correspondentes, e confirma o produto por `sourceAdId` observado em `/sp/productAds/list`, com o mesmo ASIN e, para seller, SKU. Vendor usa o ASIN selecionado sem criar SKU. Essa seleção comprova um recurso real no perfil; não afirma elegibilidade atual de catálogo. Não há produto derivado de landing URL ou criado para satisfazer uma FK.

Cada campanha/grupo/anúncio/palavra é criado explicitamente `PAUSED`, por meio de `NativeSend`, com intenção determinística contendo método/path/corpo e nenhuma credencial. O parser exige exatamente o índice zero, um único sucesso, lista de erros vazia, ID consistente e representação correspondente. HTTP 207 isolado não confirma sucesso. Como o exemplo de ad group omite estado e vínculo, uma leitura filtrada por campaignId/adGroupId confirma esses campos antes de emitir recibo. Falha dessa leitura após escrita é sempre resultado incerto, inclusive quando a leitura recebe HTTP 403.

Pausa altera a campanha. Retomada exige campanha observada pausada e novo preflight, habilita palavras/anúncio/grupo e habilita a campanha por último. Orçamento é alterado e confirmado na representação. Observação de campanha habilitada exige filhos correspondentes habilitados; ausência de recurso ou resposta insuficiente resulta em `unknown`, sem inventar exclusão, conclusão ou métricas zero.

Os testes compilados com transporte controlado em `tests/functional/amazon-publisher.test.mjs` cobrem seleção seller/vendor, região/perfil, moeda exata, árvore pausada, replay de recibos, índices/erros contraditórios, confirmação posterior, controles e observações. Não houve uso de credencial ou chamada real com efeito externo.

## Lacunas concretas e limites

- O método síncrono legado `metrics` continua retornando `CAPABILITY_NOT_SUPPORTED`. O fluxo assíncrono `requestReport`/`collectReport`, descrito abaixo, integra a operação `sync_metrics` ao worker com journal e download GZIP; não há submissão fora do diário.
- A coleção não contém resposta de `/eligibility/product/list`; não há parser de elegibilidade inventado. Somente um produto já observado no perfil pode ser selecionado.
- O contrato recuperado não demonstra filtros/paginação de product ads. O adaptador usa a listagem documentada; se o recurso selecionado não aparece na página recebida, não há confirmação. A listagem de campanhas é limitada a cem resultados; uma campanha fora da página observada permanece `unknown`.
- Erros por item não têm classificação de efeito demonstrada; qualquer erro, duplicidade, índice ausente ou contradição de estado deixa a escrita incerta. Não há retry automático de escrita nem alegação de idempotência nativa da Amazon.
- Mínimos/constraints de marketplace e permissões finais continuam sujeitos ao provedor. O host de documentação completa segue bloqueado; ampliar o contrato exige fonte oficial adicional e novos testes. Homologação externa requer conta autorizada do usuário e limites explícitos.

## Reporting assíncrono com lacunas explícitas

A continuação após1.3.1 implementa POST /reporting/reports, GET /reporting/reports/{reportId}, ticket no journal, polling agendado e download sem credenciais do GZIP_JSON assinado. Usa Content-Type application/vnd.createasyncreportrequest.v3+json, host regional e profile scope, adProduct SPONSORED_PRODUCTS/reportTypeId spCampaigns, groupBy campaign/adGroup e colunas demonstradas na coleção. O ID conhecido impede nova submissão automática.

O parser limita bytes e linhas, mantém números JSON lexicalmente exatos, valida datas/metadados de configuração e deduplica campaign/adGroup/date. Soma somente a campanha solicitada. Contradição, arquivo inválido ou erro não vira zero nem observação parcial silenciosa. Downloads não seguem redirects nem recebem Authorization/client ID do provedor. Conexões usam IP público fixado; o opt-in administrativo de DNS pelo proxy exige host exato e filtragem pelo proxy, conforme ADR012.

A coleção demonstra os nomes dos campos, mas não comprova a escala de cost ou o fuso dos buckets. Por isso somente impressões/cliques são anunciados: costMicros e timeZone são null, unavailableFields é explícito e complete=false. Isso não é integração financeira completa e não permite agregar a série com janelas externas. Não aproveitar a unidade do orçamento, DSP, API Unified ou Marketing Stream. A fonte oficial completa ainda precisa ser obtida para fechar esses campos.

Casos regionais, persistência, GZIP, escopo, respostas perdidas, metadata divergente, URL expirada, expansão excessiva e UI passaram em testes controlados. Homologação real continua pendente; a regressão desta continuação está registrada em VALIDACAO-REPORTING-NATIVO.json. O instalador1.3.1 anterior não contém esta continuação.
