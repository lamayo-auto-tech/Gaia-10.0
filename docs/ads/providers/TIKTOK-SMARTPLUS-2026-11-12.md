# TikTok Ads — Smart+ para website

Consulta em 12/11/2026. Estado: contrato de criação da campanha raiz examinado; compilador nativo local implementado. Publicação integrada, grupos, anúncios, mídia, controle e métricas continuam pendentes. Nenhuma chamada de escrita ou conta real foi usada.

## Fonte e versão

Repositório oficial: [tiktok/tiktok-business-api-sdk](https://github.com/tiktok/tiktok-business-api-sdk/tree/f809c396520df2d7b201a9ccc5378d822b728ed3). O `git ls-remote ... HEAD` retornou `f809c396520df2d7b201a9ccc5378d822b728ed3`, igual à referência examinada anteriormente. Arquivo obtido por HTTPS com TLS verificado; SHA-256 do tarball: `61d2d96f55ac7a17485db39bbe33d27379d3c44bef068cc092cba118b041dc91`.

| Arquivo oficial em `yml_files/`         | SHA-256                                                            |
| --------------------------------------- | ------------------------------------------------------------------ |
| `smart_plus_campaign_create.yml`        | `c2562971cacf63254be763b0d89368fbed36cee14afe5e9adb3591c076bcbfb8` |
| `smart_plus_campaign_status_update.yml` | `465c349acf697e9db6edaabd562439726eb282974f5871093185f61b5dac05e7` |
| `smart_plus_adgroup_create.yml`         | `ce5ff0531e08c0a7be2b2139c37766718d0f0376d89808f2a718848b8941130b` |
| `smart_plus_ad_create.yml`              | `562d65ba248107dc3626b048cdde47596da2c956dd1311124e103bd2ae7a496b` |

O SDK informa `/open_api/v1.3/`; o OpenAPI individual identifica versão do documento `1.0.0`. Isso não é um grant da conta nem prova de vigência/aceitação externa de todo campo.

## Operação compilada

- `POST https://business-api.tiktok.com/open_api/v1.3/smart_plus/campaign/create/`, JSON.
- Autenticação: o SDK JavaScript coloca `Access-Token` no header. O YAML individual chama esse parâmetro de query; usar o header já usado pela conexão, nunca registrar nem colocar token em URL.
- Obrigatórios no schema: `advertiser_id`, `campaign_name`, `objective_type`, `request_id`.
- `advertiser_id` e `request_id` são strings convertidas para `int64` no contrato. IDs são mantidos como string. Não enviar um UUID no `request_id`.
- Subconjunto escolhido: `objective_type=WEB_CONVERSIONS`, `sales_destination=WEBSITE`, `budget_mode=BUDGET_MODE_TOTAL`, `operation_status=DISABLE` e categorias declaradas em `special_industries`.
- `TRAFFIC` aparece no enum amplo, mas está marcado `is_valid=false` para este produto. Não traduzir o objetivo genérico de tráfego para Smart+.
- `BUDGET_MODE_TOTAL` e `BUDGET_MODE_DYNAMIC_DAILY_BUDGET` estão marcados válidos; o compilador suporta apenas total. Não converter o orçamento diário do Blueprint para total implicitamente.
- O orçamento é um número JSON (`double` no schema). O compilador recebe uma string decimal já em unidade nativa e produz o lexema numérico sem arredondar por `Number`; não calcula câmbio nem escala a partir de `dailyBudgetMinor`. Os limites locais de representação do compilador não são anunciados como mínimos/máximos financeiros do TikTok.
- `DISABLE` impede que o compilador produza uma intenção de campanha ativa; não comprova pausa dos filhos, moderação, entrega nem ausência de custos de outros recursos. A integração precisa observar todos os níveis.
- O schema de resposta 200 deixa `data.properties` vazio. `x-open-rules.response_rule` cita `campaign_id`, mas isso é evidência auxiliar, não um decoder de sucesso implementado.

Implementação: `server/src/adapters/providers/tiktok-smartplus.ts`. O módulo não recebe tokens, não chama o gateway, não cria jobs e não altera capabilities. Seus testes estão em `tests/unit/tiktok-smartplus.test.ts`; a execução é registrada pelo runner central da entrega.

## Demais operações e bloqueios para habilitar publicação

| Etapa        | Evidência encontrada                                                                                                         | Restante obrigatório                                                                                                                               |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grupo        | `smart_plus_adgroup_create.yml`: conta, campanha, promoção, targeting, agenda, otimização, billing e request ID obrigatórios | Spec própria, resolução de pixel/identidade/localidades e validação de moeda/fuso/agenda da conta; sem copiar grupo Google/Meta                    |
| Anúncio      | `smart_plus_ad_create.yml`: conta, grupo e nome obrigatórios; criativos e vídeo têm estruturas próprias                      | Pipeline de vídeo, conteúdo validado, upload/processamento nativo e vínculo por conta/hash; não usar PNG como vídeo                                |
| Controle     | Status update aceita 1..20 campaign IDs e `DISABLE`, `ENABLE`, `DELETE`                                                      | Resultados por item, observação do efeito, aprovação/limites para ativação; `DELETE` não será fallback de pausa                                    |
| Idempotência | `request_id` nativo obrigatório na criação raiz e de grupo                                                                   | Persistir ID por intent e confirmar escopo/retenção/lookup em fonte oficial; não presumir repetição segura após timeout                            |
| Métricas     | SDK contém report Smart+                                                                                                     | Confirmar definições, unidades, janelas, paginação, timezone e atrasos antes de alimentar o painel                                                 |
| Quotas/erros | Esquemas citam documentação oficial de códigos                                                                               | Dossiê por operação, `Retry-After`, classificação de certeza e reconciliação; não declarar todo 4xx sem efeito                                     |
| Autorização  | A conexão existente consulta advertiser com token do usuário                                                                 | Permissões vigentes do aplicativo/conta, elegibilidade Smart+, recursos e limites explícitos; não habilitar escrita por uma verificação de conexão |

A publicação ponta a ponta depende também de spec/revisão por destino e etapas duráveis do motor GAIA. São pendências de implementação, não uma solicitação da conta pessoal do mantenedor. Não há publicador TikTok habilitado nesta entrega.
