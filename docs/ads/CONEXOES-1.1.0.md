# Conexões de anúncios — GAIA 1.1.0

Cada usuário configura suas próprias credenciais em Conexões. Nenhuma conta ou
credencial do mantenedor é necessária para desenvolver ou distribuir o aplicativo.
O instalador não inclui tokens, segredos de aplicativos ou dados de contas.

## Entrega

Google e Meta mantêm os fluxos existentes. Os novos adaptadores executam consultas
autenticadas de contas e usam o mesmo cofre, permissões, auditoria, substituição de
credenciais e desconexão. Não enviam operações de publicação, ativação ou orçamento.

| Serviço   | Consulta                                                                                         | Dados informados pelo usuário        |
| --------- | ------------------------------------------------------------------------------------------------ | ------------------------------------ |
| TikTok    | `GET /open_api/v1.3/advertiser/info/`                                                            | Token e ID do anunciante             |
| Spotify   | `GET /ads/v3/ad_accounts/{id}`                                                                   | Token OAuth Ads e UUID da conta      |
| Pinterest | `GET /v5/ad_accounts`                                                                            | Token autorizado                     |
| Microsoft | `POST /CustomerManagement/v13/CurrentUser/Query`, `POST /CustomerManagement/v13/Accounts/Search` | Token OAuth e token de desenvolvedor |
| LinkedIn  | `GET /rest/adAccounts?q=search`                                                                  | Token autorizado para Marketing API  |
| Snapchat  | `GET /v1/adaccounts/{id}`                                                                        | Token OAuth e UUID da conta          |
| Amazon    | `GET /v2/profiles` no host oficial da região                                                     | Token, ID do aplicativo e região     |

Os POSTs Microsoft acima são consultas de leitura. O ID do usuário pesquisado vem
da resposta autenticada de CurrentUser. TikTok, Spotify e Snapchat só aceitam a
conta solicitada; uma resposta com outro ID não confirma a conexão.

Tokens ficam em headers, nunca em URLs. As origens HTTPS são fixas, redirects são
recusados, há timeout e limite de resposta. A região Amazon seleciona somente um
dos três hosts oficiais. IDs e respostas são validados; campos desconhecidos não
são convertidos em métricas ou confirmações. Respostas vazias indicam ausência de
recursos; erros ou formatos inesperados não indicam uma conta conectada.

As consultas retornam até 100 contas. O indicador de mais recursos é preservado
quando disponível; não é prometida descoberta completa. Os fluxos de token são
manuais: tokens expirados devem ser substituídos pelo usuário. Não foi adicionado
um aplicativo OAuth compartilhado nem um novo assistente de login automático.

## Fontes e limites da evidência

- [TikTok Business API SDK](https://github.com/tiktok/tiktok-business-api-sdk)
- [Spotify Ads Agentic Tools](https://github.com/spotify/ads-agentic-tools)
- [Pinterest OpenAPI](https://github.com/pinterest/api-description)
- [Microsoft Advertising SDK](https://github.com/BingAds/BingAds-Python-SDK)
- [LinkedIn Marketing API](https://learn.microsoft.com/linkedin/marketing/integrations/ads/account-structure/create-and-manage-accounts)
- [Snapchat Marketing API](https://developers.snap.com/api/marketing-api/Ads-API/ad-accounts)
- [Amazon Ads Profiles](https://advertising.amazon.com/API/docs/en-us/reference/2/profiles)

Os testes usam respostas controladas exclusivamente nas fixtures e verificam
URLs, headers, corpos, erros, limites e isolamento. O produto usa o transporte
real. Não foram usadas contas pessoais do mantenedor nem feitas chamadas
autenticadas a contas reais. A rede do ambiente bloqueou parte dos portais de
documentação; essa limitação não foi apresentada como aprovação do provedor.
Os resultados automáticos não comprovam acesso ou habilitação de qualquer conta.

## Dados e interface

A migração aditiva 0011 amplia somente os provedores permitidos nas conexões.
Migrations publicadas anteriormente permanecem imutáveis. A atualização continua
sujeita a backup e verificação de checksums. Backups com ledger exato 0007 a 0010
podem ser atualizados pelo fluxo de restauração existente, preservando o original.

Os contratos de publicação continuam limitados a Google e Meta. Os cartões não
anunciam campanhas ou métricas para os novos serviços. Mensagens recebidas das APIs
não são copiadas para a interface: o usuário recebe orientações controladas.
Detalhes de suporte ficam separados, e falhas de página não exibem JSON interno.
