# Pinterest Ads — contrato nativo 5.28.0

Verificado em 12/11/2026. ID do plano: ADS-PI-01 / BASE-02. Estado: preparação nativa implementada; publicação integrada, métricas e homologação continuam pendentes. O catálogo de capacidades continua recusando escrita Pinterest.

## Fonte e integridade

- [OpenAPI oficial](https://github.com/pinterest/api-description/blob/51aca009f10a90283ccdf3956d509fc995ebac23/v5/openapi.yaml), versão 5.28.0, commit `51aca009f10a90283ccdf3956d509fc995ebac23`.
- SHA-256 do arquivo consultado: `1f14913381fe507d55e9e162c717b4b79f11077dcaf2329bb68d4f46940964a7`.
- `git ls-remote https://github.com/pinterest/api-description.git HEAD` confirmou esse commit como HEAD na consulta.
- O portal `https://developers.pinterest.com/docs/api-features/managing-ads/` foi bloqueado pelo proxy com HTTP 403 no CONNECT. A fonte GitHub foi obtida normalmente com TLS verificado. Esse bloqueio não significa falta de credencial do usuário nem ausência da API.

## Formato implementado no preparador

`server/src/adapters/providers/pinterest-native.ts` prepara somente requisições; não possui transporte, cofre, bypass de aprovação nem ativa capacidades. Não envia chamadas e não produz IDs externos. É uma fundação para a integração futura, não suporte de campanha anunciado ao usuário.

Formato: CONSIDERATION, orçamento diário no grupo (não CBO), bid MAX_BID/CLICKTHROUGH, um anúncio REGULAR com Pin existente. Campanha, grupo e anúncio levam `status=PAUSED` explicitamente; o default da campanha é ACTIVE e não pode ser herdado. Não cria Pins/conteúdo orgânico nem converte imagem em Pin. Não converte objetivos Google/Meta.

| Etapa    | Método/path em api.pinterest.com                 | Dados/condições                                                                                                                   |
| -------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Campanha | POST `/v5/ad_accounts/{ad_account_id}/campaigns` | Array batch; CONSIDERATION, PAUSED, `is_campaign_budget_optimization=false`, horários Unix explícitos                             |
| Grupo    | POST `/v5/ad_accounts/{ad_account_id}/ad_groups` | ID de campanha confirmado, PAUSED, `budget_type=DAILY`, `budget_in_micro_currency`, `bid_in_micro_currency`, targeting e horários |
| Anúncio  | POST `/v5/ad_accounts/{ad_account_id}/ads`       | ID de grupo confirmado, Pin existente, `creative_type=REGULAR`, PAUSED                                                            |

As três escritas exigem OAuth `ads:write`. Leitura de analytics exige `ads:read`; Pin/recurso precisa de acesso próprio conforme o endpoint consultado. Consulta de conta anterior não comprova esses grants. Tokens pertencem à instalação/usuário e não são argumentos dos preparadores.

O preparador aceita micros inteiros positivos como string, convertendo para número JSON apenas quando representável exatamente em inteiro seguro. Valores acima de `Number.MAX_SAFE_INTEGER` são recusados; não há arredondamento, câmbio ou conversão implícita de minor units. IDs permanecem strings, inclusive acima do intervalo seguro de Number. Isso não verifica mínimos de orçamento/lance aplicáveis à conta, moeda ou país; o lookup/validador contextual precisa fornecê-los antes de habilitar uma escrita.

`AdAccount` usa `time_zone` IANA e `currency`. Não reconstruir contexto histórico usando a conta atual. O schema TargetingSpec usa `LOCATION` como array de strings, enquanto a descrição inclui um exemplo de objeto country_codes/metro_codes; a implementação usa o tipo de schema, aceita somente códigos já consultados e selecionados, e exige validação documental/externa antes do rollout. Não transforma nomes em códigos nem afirma elegibilidade de um código lexicalmente válido.

## Resposta, incerteza e reconciliação

As criações batch têm até 30 itens no contrato oficial. O preparador desta fatia usa um item por etapa. HTTP 200 pode conter erro por item: o parser exige exatamente um item, dados de ID como string, mesma conta, estado PAUSED e parentes/Pin esperados quando fornecidos. `exceptions` com conteúdo, cardinalidade diferente, identidade ausente/divergente ou ACTIVE geram `REMOTE_OUTCOME_UNKNOWN`. Não presume rejeição sem efeito e não autoriza retry.

O parser retorna apenas confirmação de configuração pausada, sem dizer moderação aprovada, entrega ou gasto. Deve ser consumido pelo executor somente após persistir intenção, hash, reserva/limites, grant/versão e aprovação. O executor precisa persistir recibo/ID mesmo se perder autorização após uma chamada em voo e reconciliar antes de repetir. Não foi encontrada garantia de chave de idempotência nas operações examinadas; nenhum header de idempotência foi inventado. Busca por nome não comprova unicidade.

## Pendências para habilitar

- Integrar spec discriminada Pinterest e recursos verificados ao Studio, aprovações, limites por conta e execução durável por destino. São pendências internas de implementação, não exigência de conta pessoal do mantenedor.
- Validar acesso/eligibilidade do aplicativo e conta do usuário final, Pin autorizado, mínimos por moeda/país e detalhes de targeting. Não solicitar segredos no chat.
- Contratos e testes de status/orçamento, descoberta paginada, analytics (janela, unidade, fuso, atraso, paginação e revisão), read-back e reconciliação específica da escrita. Não há inventário externo ou relatório implementado neste módulo.
- Revalidar a documentação complementar no host bloqueado antes do rollout e homologar uma conta voluntária autorizada com limites explícitos quando disponível. Não há evidência de chamada real de campanha.

## Testes

`tests/unit/pinterest-native.test.ts` verifica hierarquia pausada, IDs grandes preservados, Pin existente, unidades exatas, rejeição de dinheiro inválido/sem precisão, contexto inválido, ownership/parent errado e sucesso parcial/ambíguo batch. Fixtures ficam exclusivamente no teste. A suíte deve ser executada pelo check central; registrar o resultado da execução na evidência consolidada, não inferi-lo da existência do arquivo.
