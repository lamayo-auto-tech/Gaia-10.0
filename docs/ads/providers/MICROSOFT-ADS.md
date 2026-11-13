# Microsoft Advertising — contrato parcial revisto em 12/11/2026

Estado: consulta de contas existente; publicador integrado pendente. Nenhuma chamada autenticada ou escrita real foi executada nesta revisão. Não há capacidade de publicação nova habilitada.

## Evidência oficial recuperada

[Microsoft BingAds Python SDK, commit c465f551530a93601307de7ee196b6befe813d08](https://github.com/BingAds/BingAds-Python-SDK/tree/c465f551530a93601307de7ee196b6befe813d08) foi baixado por HTTPS com TLS verificado. O arquivo e os arquivos examinados têm SHA-256 no [registro de evidência](MICROSOFT-LINKEDIN-SNAPCHAT-EVIDENCE.json). A versão do documento OpenAPI indicada nos modelos gerados é 1.0.0; o serviço é v13. Isso é evidência de contrato do SDK, não de elegibilidade de uma conta nem de contrato remoto atual homologado.

- `AddCampaignsRequest`: `AccountId` e lista `Campaigns`.
- `Campaign`: `Status`, `DailyBudget`, `BudgetType`, `TimeZone`, `CampaignType`, `BiddingScheme` e outros campos próprios. Enum de estado inclui `Paused`; o SDK não prova sozinho os campos obrigatórios nem a semântica de cada modalidade.
- Serializador REST: `POST /CampaignManagement/v13/Campaigns`; autenticação envolve `Authorization`, `CustomerAccountId`, `CustomerId`, `DeveloperToken` (além dos campos legados indicados pelo gerador).
- `AddCampaignsResponse`: lista posicional `CampaignIds` com elementos nulos e `PartialErrors` com `Index`; o próprio teste oficial `test_rest_snapshot_parity.py` conserva os nulos. Um 200 com erro parcial não confirma o lote inteiro.
- `AdvertiserAccount`: `Id` e `ParentCustomerId` separados. O ID do cliente gerenciador não pode ser substituído pelo ID da conta. A leitura atual do GAIA ainda projeta somente o ID de conta; falta persistir a relação observada e autorizada com o cliente antes da escrita.
- O `configuration.py` gerado contém host de desenvolvimento `https://[::]:10098`; esse valor não é um endpoint de produção. Não foi usado para construir uma chamada.

## Código preparado

`server/src/adapters/providers/microsoft-campaign-contract.ts` oferece dois helpers sem rede: preservação exata de `Id`/`ParentCustomerId` e interpretação conservadora de receipts posicionais. IDs são strings, sem arredondamento de 64 bits. ID nulo sem erro, ID duplicado ou ID simultâneo a erro ficam desconhecidos. Mensagens/detalhes nativos não são devolvidos. `confirmed_id` confirma somente o identificador recebido; não comprova pausa, moderação, entrega ou cobrança. `reported_error` não autoriza repetição automática da escrita.

Os cenários úteis estão em `tests/unit/microsoft-campaign-contract.test.ts`; sua execução é registrada pelo agente integrador. Não há compilador de anúncio nem transporte de publicação conectado: campos sem documentação completa não foram inventados.

## Bloqueios e próximo passo concreto

[AddCampaigns oficial](https://learn.microsoft.com/en-us/advertising/campaign-management-service/addcampaigns?view=bingads-13) foi consultado nesta máquina e negado pelo proxy (`CONNECT 403`), antes de uma resposta da Microsoft. Liberar `learn.microsoft.com` nas configurações de rede permite revalidar requisitos, host e semântica de criação/pausa/erros/reconciliação; isso não fornece credenciais ou aprovação da API.

Ainda é necessário:

1. Completar o dossiê de pesquisa/RSA: campos obrigatórios, orçamento/lance decimal exatos, fuso, calendário, localidades, recursos e permissões de cada chamada. O campo `DailyBudget` é decimal no contrato; não reutilizar micros Google nem converter dinheiro por `Number` sem codec exato.
2. Persistir `ParentCustomerId` junto da identidade/grant da conta; passar `CustomerId`, `CustomerAccountId` e `AccountId` pelos lugares corretos e revalidar a relação antes do envio.
3. Suportar explicitamente os hosts reais de CampaignManagement/Reporting no gateway e no ambiente. A allowlist atual só contém CustomerManagement. Acrescentar domínios não implementa os serviços.
4. Integrar revisão/aprovação, reservas, etapas duráveis, receipts por item e reconciliação sem repetir escrita incerta. Implementar campanha/grupo/RSA/palavras-chave e observação de pausa com testes de contrato.
5. Implementar relatórios assíncronos/paginação e proveniência; só então habilitar a capability correspondente. Homologação real é separada e depende da conta autorizada do usuário final e de limites explícitos.

## Fonte oficial adicional acessível

O repositório MicrosoftDocs/Advertising foi localizado e conferido em `1a0d3c750a61936c3d4ebeecf2b6dd48ad826908`. [Registro de arquivos e hashes](MICROSOFT-DOCS-SOURCE.json). O portal learn.microsoft.com continua bloqueado na política observada, mas o conteúdo desses documentos oficiais agora é acessível via GitHub. Isso resolve a lacuna documental dessas operações; não conclui sua integração.

- AddCampaigns REST: POST `https://campaign.api.bingads.microsoft.com/CampaignManagement/v13/Campaigns`.
- GetCampaignsByAccountId REST: POST `https://campaign.api.bingads.microsoft.com/CampaignManagement/v13/Campaigns/QueryByAccountId`; sem CampaignType explícito retorna somente Search. Não anunciar todas as modalidades por esse default.
- Headers REST documentados: Authorization com Bearer, DeveloperToken, CustomerAccountId coerente com AccountId no corpo e CustomerId do cliente/manager efetivamente autorizado. ParentCustomerId da conta não pode ser perdido ou trocado pelo AccountId.
- CampaignIds é posicional, com null nos itens não adicionados; PartialErrors não é uma lista posicional equivalente. Os parsers conservadores existentes permanecem fundamentos, sem habilitar transporte/escrita.

Os preparadores de payload, mídia/recurso, aprovação/limites, receipt por etapa, reconciliação e reporting completo ainda exigem implementação e testes antes de habilitar publicação.

## Contrato de reporting recuperado nesta retomada

Em13/11/2026 foram recuperados pelo GitHub oficial os documentos SubmitGenerateReport, PollGenerateReport, CampaignPerformanceReportRequest/Column, ReportRequestStatus e ReportTime no mesmo commit MicrosoftDocs fixado. Os hashes completos estão no registro de fontes. Portanto o portal bloqueado não impede estudar este contrato.

ReportRequestId tem até40 caracteres e pode conter qualquer caractere; não impor regex de ID numérico. O polling deve usar o ID retornado; a URL de download só vale quando Status=Success, pode ser nula por ausência de dados e expira em cinco minutos. A documentação proíbe depender de um domínio fixo de download e informa ZIP. Não estender automaticamente a allowlist de credenciais para esse download nem registrar a URL assinada.

No checkpoint1.3.1, a integração ainda não existia: requeria ciclo durável de geração/poll/download com prazos próprios, transporte sem credenciais para a URL retornada, limites de ZIP/CSV e interpretação exata de Spend/moeda/fuso/cobertura. O contrato NativeMetrics síncrono não sustentava esse ciclo; a implementação assíncrona está na seção seguinte. Não habilitar capability apenas por parser ou por submissão de relatório. Não se trata de falta de token pessoal do mantenedor.

## Reporting integrado ao motor nativo

A continuação após1.3.1 adiciona request/collect assíncronos ao adaptador. Submit e Poll usam Reporting/v13/GenerateReport, CustomerId/CustomerAccountId e token do grant verificado. Ticket reconhecido fica no journal; consulta e download não repetem Submit. Migration0016 agenda novas consultas e mantém prioridade de pausa.

O formato inicial é histórico Summary, Csv2.0, AccountId/CampaignId/CurrencyCode/Impressions/Clicks/Spend, scope de uma campanha e ReturnOnlyCompleteData=true. Janela de até90 dias completos; hoje é recusado localmente. ZIP é validado em memória, limitado a8MiB/32MiB e um CSV com CRC; CSV exige IDs/moeda exatos e no máximo uma linha Summary. Sucesso sem URL é ausência de dados documentada; pending/falhas não viram zero. Spend usa decimal exato, sem Number; o guia oficial define relatórios relativos a UTC. Completo é cobertura da coleta, não fatura final.

Testes focados de contrato/worker/formatos passaram; o resultado consolidado da regressão completa/restore está em VALIDACAO-REPORTING-NATIVO.json. Nenhuma conta real foi usada. O catálogo anuncia somente a operação assíncrona integrada; o método síncrono legado continua indisponível.
