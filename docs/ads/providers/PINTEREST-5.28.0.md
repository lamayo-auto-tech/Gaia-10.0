# Pinterest Ads — contrato nativo 5.28.0

Contrato verificado em 12/11/2026; adaptador implementado em 13/11/2026. ID do plano: ADS-PI-01 / BASE-02. Estado: preparador e adaptador nativo com preflight, publicação pausada, controles, leitura de configuração e analytics. Homologação com uma conta autorizada continua pendente; os testes usam somente transporte controlado.

## Fonte e integridade

- [OpenAPI oficial](https://github.com/pinterest/api-description/blob/51aca009f10a90283ccdf3956d509fc995ebac23/v5/openapi.yaml), versão 5.28.0, commit `51aca009f10a90283ccdf3956d509fc995ebac23`.
- SHA-256 do arquivo consultado: `1f14913381fe507d55e9e162c717b4b79f11077dcaf2329bb68d4f46940964a7`.
- `git ls-remote https://github.com/pinterest/api-description.git HEAD` confirmou esse commit como HEAD na consulta.
- O portal `https://developers.pinterest.com/docs/api-features/managing-ads/` foi bloqueado pelo proxy com HTTP 403 no CONNECT. A fonte GitHub foi obtida normalmente com TLS verificado. Esse bloqueio não significa falta de credencial do usuário nem ausência da API.

## Formato implementado no preparador

`server/src/adapters/providers/pinterest-native.ts` prepara requisições. `pinterest-publisher.ts` implementa `NativePublisher` sobre `ProviderGateway`; cada escrita exige o callback durável `NativeSend`, com intenção sem credenciais e recibo decodificado dentro da chamada. Aprovação, reserva, credenciais e concessões pertencem ao executor.

Formato: CONSIDERATION, orçamento diário no grupo (não CBO), bid MAX_BID/CLICKTHROUGH, um anúncio REGULAR com Pin existente. Campanha, grupo e anúncio levam `status=PAUSED` explicitamente; o default da campanha é ACTIVE e não pode ser herdado. Não cria Pins/conteúdo orgânico nem converte imagem em Pin. Não converte objetivos Google/Meta.

| Etapa    | Método/path em api.pinterest.com                 | Dados/condições                                                                                                                   |
| -------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Campanha | POST `/v5/ad_accounts/{ad_account_id}/campaigns` | Array batch; CONSIDERATION, PAUSED, `is_campaign_budget_optimization=false`, horários Unix explícitos                             |
| Grupo    | POST `/v5/ad_accounts/{ad_account_id}/ad_groups` | ID de campanha confirmado, PAUSED, `budget_type=DAILY`, `budget_in_micro_currency`, `bid_in_micro_currency`, targeting e horários |
| Anúncio  | POST `/v5/ad_accounts/{ad_account_id}/ads`       | ID de grupo confirmado, Pin existente, `creative_type=REGULAR`, PAUSED                                                            |

As três escritas exigem OAuth `ads:write`. Leitura de analytics exige `ads:read`; Pin/recurso precisa de acesso próprio conforme o endpoint consultado. Consulta de conta anterior não comprova esses grants. Tokens pertencem à instalação/usuário e não são argumentos dos preparadores.

O envelope de entrada tem exatamente `provider`, `format`, `accountId`, `name`, `currency` e `configuration`. A configuração tem exatamente `groupName`, `adName`, `pinId`, `locationCodes`, `dailyBudgetMicros`, `bidMicros`, `startTime` e `endTime`. O adaptador deriva `dailyBudgetMinor` por divisão inteira por 10.000; micros fracionários de centavo ou acima do inteiro JSON seguro são recusados. A fatia suporta somente moedas de duas casas presentes no enum oficial: USD, GBP, CAD, EUR, AUD, NZD, SEK, ILS, CHF, HKD, SGD, NOK, DKK, PLN, RON, HUF, CZK, BRL, MXN, ARS, COP, INR e TRY. Não aceita UNK, JPY, KRW ou CLP.

O preparador aceita micros inteiros positivos como string, convertendo para número JSON apenas quando representável exatamente em inteiro seguro. Valores acima de `Number.MAX_SAFE_INTEGER` são recusados; não há arredondamento, câmbio ou conversão implícita de minor units. IDs permanecem strings, inclusive acima do intervalo seguro de Number. Isso não verifica mínimos de orçamento/lance aplicáveis à conta, moeda ou país; o lookup/validador contextual precisa fornecê-los antes de habilitar uma escrita.

`AdAccount` usa `time_zone` IANA e `currency`. Não reconstruir contexto histórico usando a conta atual. O schema TargetingSpec usa `LOCATION` como array de strings, enquanto a descrição inclui um exemplo de objeto country_codes/metro_codes; a implementação usa o tipo de schema, aceita somente códigos já consultados e selecionados, e exige validação documental/externa antes do rollout. Não transforma nomes em códigos nem afirma elegibilidade de um código lexicalmente válido.

O preflight consulta `GET /v5/ad_accounts/{id}`, exige ID/moeda iguais ao destino e fuso IANA válido. Consulta `GET /v5/pins/{pin_id}?ad_account_id={id}` e exige `is_owner=true`, `is_standard=true`, `creative_type=REGULAR`: o parâmetro usa o proprietário da conta como usuário da operação conforme a descrição oficial; acesso a um Pin em group board por si só não basta nesta fatia. Os códigos selecionados precisam existir no catálogo `GET /v5/resources/targeting/LOCATION?ad_account_id={id}`, cujo exemplo oficial retorna uma lista de mapas código/nome.

## Controle, observação e métricas

Os controles usam `PATCH /v5/ad_accounts/{id}/campaigns`, `/ad_groups` e `/ads`, em batches de um item com ID explícito. Pausa atualiza campanha, grupo e anúncio nessa ordem; retomada atualiza anúncio, grupo e campanha. Alteração de orçamento atualiza somente `budget_in_micro_currency` do grupo DAILY. Antes de escrever, o adaptador relê os três recursos e verifica conta, parentes, objetivo CONSIDERATION, campanha sem CBO e Pin original. Retomada também repete preflight. Recibos de alteração exigem ID/ownership/parentes/estado ou valor de orçamento correspondente; resposta parcial ou ambígua interrompe a sequência sem retry.

O preflight recebe a ação: para pausa verifica somente o contexto da conta, dispensando nova leitura do Pin e do catálogo de targeting. Assim, perda posterior de acesso ao Pin não impede revisar e pausar uma hierarquia existente; o controle ainda exige ownership e parentes confirmados pelos endpoints dos anúncios.

Observação relê os mesmos IDs e deriva o estado configurado da hierarquia. Qualquer nível PAUSED mantém entrega configurada como pausada; todos ACTIVE indicam configuração ativa, sem afirmar aprovação ou entrega. `summary_status=COMPLETED` da campanha é exposto como concluído. Orçamento retorna minor units somente para DAILY com valor inteiro exato de centavos; valores não representáveis produzem orçamento desconhecido.

Analytics usa `GET /v5/ad_accounts/{id}/campaigns/analytics`, `granularity=TOTAL`, um `campaign_ids` e colunas `CAMPAIGN_ID,TOTAL_IMPRESSION,TOTAL_CLICKTHROUGH,SPEND_IN_MICRO_DOLLAR`. As datas são UTC, YYYY-MM-DD, sem futuro e dentro da janela oficial de 90 dias. O contrato diz que MICRO_DOLLARS usa a moeda da conta, inclusive quando ela não é USD; o adaptador preserva micros e contadores inteiros como strings. Exige uma linha da campanha e todos os três valores: coluna ausente, cardinalidade divergente ou valor inválido não vira zero. Reporta UTC, fuso padrão documentado do Pinterest, sem usar o parâmetro beta `reporting_timezone`. A resposta não contém watermark ou garantia de fechamento: `complete=false`, inclusive em janelas históricas. Não há bookmark neste endpoint síncrono de analytics; descoberta paginada de inventário permanece fora deste adaptador.

## Resposta, incerteza e reconciliação

As criações batch têm até 30 itens no contrato oficial. O preparador desta fatia usa um item por etapa. HTTP 200 pode conter erro por item: o parser exige exatamente um item, dados de ID como string, mesma conta, estado PAUSED e parentes/Pin esperados quando fornecidos. Campanha/grupo usam arrays `exceptions`; anúncio usa um objeto Error, portanto sucesso de anúncio deve omitir esse campo. Exceção presente no anúncio, array com conteúdo nos demais itens, cardinalidade diferente, identidade ausente/divergente ou ACTIVE geram `REMOTE_OUTCOME_UNKNOWN`. Não presume rejeição sem efeito e não autoriza retry.

O parser retorna apenas confirmação de configuração pausada, sem dizer moderação aprovada, entrega ou gasto. Deve ser consumido pelo executor somente após persistir intenção, hash, reserva/limites, grant/versão e aprovação. O executor precisa persistir recibo/ID mesmo se perder autorização após uma chamada em voo e reconciliar antes de repetir. Não foi encontrada garantia de chave de idempotência nas operações examinadas; nenhum header de idempotência foi inventado. Busca por nome não comprova unicidade.

## Pendências para habilitar

- Integrar spec discriminada Pinterest e recursos verificados ao Studio, aprovações, limites por conta e execução durável por destino. São pendências internas de implementação, não exigência de conta pessoal do mantenedor.
- Validar acesso/eligibilidade do aplicativo e conta do usuário final, Pin autorizado, mínimos por moeda/país e detalhes de targeting. Não solicitar segredos no chat.
- Descoberta paginada de inventário e reconciliação após resultado incerto precisam continuar no fluxo durável; busca por nome não comprova identidade nem unicidade. Não há prova de finalização/revisão das métricas na resposta oficial e nenhuma é inventada.
- Revalidar a documentação complementar no host bloqueado antes do rollout e homologar uma conta voluntária autorizada com limites explícitos quando disponível. Não há evidência de chamada real de campanha.

## Testes

`tests/unit/pinterest-native.test.ts` verifica hierarquia pausada, IDs grandes preservados, Pin existente, unidades exatas, rejeição de dinheiro inválido/sem precisão, contexto inválido, ownership/parent errado e sucesso parcial/ambíguo batch. Fixtures ficam exclusivamente no teste. A suíte deve ser executada pelo check central; registrar o resultado da execução na evidência consolidada, não inferi-lo da existência do arquivo.

`tests/functional/pinterest-publisher.test.mjs` importa o adaptador compilado e cobre o envelope estrito, dinheiro exato, preflight sem escrita, hierarquia PAUSED completa, uma intenção durável por escrita, IDs grandes, interrupção sem retry em erro parcial/transporte, controles com IDs explícitos e ownership, atualização de orçamento, read-back e analytics incompleto sem zeros artificiais. O transporte é exclusivamente local e controlado; nenhuma chamada real de anúncios foi executada por esses testes. Execução fica a cargo da verificação central da entrega.
