# Amazon Ads — Sponsored Products v3

Verificado em 12/11/2026. ID do plano: ADS-AMZ-01 / BASE-02. Estado: contrato de referência recuperado; publicador integrado não implementado nem habilitado. Consulta de perfis não equivale a criação/publicação de anúncios.

## Fontes e bloqueio observado

- [Coleção oficial Amazon Ads API](https://github.com/amzn/ads-advanced-tools-docs/blob/d0a0dd97c924712cca6eb3f87a4b2916b7354c7a/postman/Amazon_Ads_API.postman_collection.json), commit `d0a0dd97c924712cca6eb3f87a4b2916b7354c7a`.
- SHA-256 do arquivo consultado: `3e8188e69f603d5dc68bc63038f798ab2f40cbc310fa3ab22d9fd0876c783f37`.
- `git ls-remote https://github.com/amzn/ads-advanced-tools-docs.git HEAD` confirmou esse commit como HEAD na consulta. Download GitHub ocorreu com TLS verificado.
- Consulta a `https://advertising.amazon.com/API/docs/en-us/sponsored-products/3-0/openapi` falhou no proxy com HTTP 403 durante CONNECT. O host do centro de documentação não está acessível neste ambiente. Não foi recebida resposta do serviço Amazon; esse resultado não estabelece ausência de credencial ou negativa do provedor à conta final.
- A própria README oficial qualifica o repositório como recursos suplementares da documentação completa. A coleção Postman contém exemplos, não substitui todos os schemas obrigatórios, semântica de erro/retry, permissões e constraints.

## Contrato demonstrado pela coleção

O produto escolhido é Sponsored Products v3. Não misturar com Sponsored Brands, DSP ou a coleção `Amazon_Ads_Unified_API.postman_collection.json`.

| Operação            | Método/path                              | Contrato de referência                                                                                        |
| ------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Listar campanhas SP | POST `/sp/campaigns/list`                | `maxResults`, `stateFilter` e paginação a confirmar no schema completo                                        |
| Criar campanhas SP  | POST `/sp/campaigns`                     | Envelope `campaigns`; nome, targetingType, state, startDate/endDate, dynamicBidding, orçamento DAILY decimal  |
| Outras etapas       | Ad groups, product ads, keywords/targets | Requerem descoberta de produtos/ASIN/SKU elegíveis e schemas próprios; não derivar da landing URL Google/Meta |

Headers demonstrados: `Authorization: Bearer …`, `Amazon-Advertising-API-ClientId`, `Amazon-Advertising-API-Scope: profileId`, `Accept` e `Content-Type: application/vnd.spCampaign.v3+json`; a criação também apresenta `Prefer: return=representation`. A API unificada usa outra identidade e não autoriza substituir scope por `Amazon-Ads-AccountId` nesta API SP v3.

A região determina o host; profileId é string da conta/perfil observado e não deve passar por Number. O orçamento de SP usa valor decimal em moeda da conta, e não micros Google/Pinterest. Datas seguem o calendário/fuso documentado da conta, não uma conversão implícita UTC. Um exemplo Postman de campanha ENABLED não autoriza omitir estado ou afirmar que a criação será pausada.

## O que impede um publicador seguro agora

O repositório suplementar alcançado não demonstra de forma completa e versionada os schemas de cada etapa e resposta por índice, inclusive parcialidade HTTP 207, garantias de estado PAUSED, erros com/sem efeito, idempotência/retenção, reconciliação, mínimos de orçamento, permissões de produto/perfil e contratos dos relatórios assíncronos. As observações do prompt anterior sobre 207/estado pausado são requisitos de revalidação, não foram usadas para inventar um parser/payload nesta fatia.

Faltam implementação interna de spec por produto/conta, seleção de produto real, revisão/aprovação, execução durável e reconciliação por destino. Esses trabalhos não exigem token do mantenedor e podem avançar assim que os contratos autoritativos forem acessíveis. Homologação externa, distinta da implementação, requer conta autorizada do usuário e limites explícitos. Nunca adicionar um produto ou ASIN fictício para satisfazer uma FK ou continuar publicação.

Nenhum publicador Amazon foi criado com base somente no exemplo incompleto. O catálogo permanece leitura de perfis e não anuncia publicação, ativação ou métricas. Nenhuma credencial foi solicitada ou usada. Não houve chamada real com efeito externo.

## Próxima ação concreta

Permitir acesso de documentação ao host `advertising.amazon.com` nas configurações de rede mantendo os demais destinos existentes; reabrir a especificação oficial completa de Sponsored Products v3 e registrar versão/hash. Esse acesso documental não concede permissão de API ou gasto e não exige segredo. Implementar e testar primeiro árvore pausada e respostas por índice; manter qualquer escrita ambígua como incerta e nunca repeti-la cegamente.
