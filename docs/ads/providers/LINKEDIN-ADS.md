# LinkedIn Ads — bloqueio de contrato verificado em 12/11/2026

Estado: consulta autenticada de contas existente; publicação, controle e métricas de campanha ainda não implementados no produto. Nenhuma capacidade foi habilitada e nenhuma operação externa foi executada nesta revisão.

[Documentação oficial de campanhas](https://learn.microsoft.com/en-us/linkedin/marketing/integrations/ads/account-structure/create-and-manage-campaigns?view=li-lms-2026-10) foi consultada por HTTPS com as configurações herdadas e TLS mantido. O proxy recusou o túnel (`CONNECT 403`), portanto não houve resposta do serviço de documentação. O [registro de acesso](MICROSOFT-LINKEDIN-SNAPCHAT-EVIDENCE.json) preserva a URL e o resultado. Como não houve conteúdo, nenhum hash de schema foi fabricado.

A versão `202610` indicada no conector de leitura atual não comprova automaticamente o contrato de escrita da mesma API. O código existente consulta contas; não há evidência nesta revisão para inventar payload de Campaign Group/Campaign/Creative, objetivo, formato ou status de publicação.

Pendência externa específica: permitir `learn.microsoft.com` na política de rede e revalidar a documentação oficial. Credenciais da conta pessoal do mantenedor não são necessárias para esse passo. Tokens/senhas não devem ser enviados no chat.

Após obter a fonte, completar o dossiê BASE-02 antes do compilador: versão/API, `LinkedIn-Version` e Rest.li, URNs reais de conta/organização, scopes e acesso do app, objetivos/formatos, hierarquia e modo de criação segura, units de budget/bid/spend, moedas/fusos/janelas, semântica de erros/parcialidade/reconciliação e reporting. Campanha, grupo e criativo exigem identidades e aprovações próprias. Conteúdo orgânico ou postagem patrocinada não será criado implicitamente.

A integração ao produto ainda requer especificação nativa, recursos/mídia, revisão/aprovação, reservas, jobs/etapas duráveis e resultados por destino, observação e coleta com proveniência. Consulta de conta não é uma autorização de publicação. Homologação externa só pode ser alegada após execução em conta voluntária autorizada, com recursos/limites e evidência sanitizada definidos.
