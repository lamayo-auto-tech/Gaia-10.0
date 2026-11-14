# LinkedIn Ads — formato integrado no código1.4.0

Atualização após resolução da rede. Documentação oficial202610 obtida com TLS verificado e hashes no [registro atual](CONTRACTS-ACCESS-2026-11-13.json). `sponsored_existing_post` integra conta ACTIVE, post público/PUBLISHED da organização, segmentação geográfica/locale e hierarquia Campaign Group→Campaign→Creative. Batch201 é reconhecido por item e o ID é registrado antes da confirmação GET; PATCH Rest.li exige204 e observação. Todos os níveis são criados PAUSED; pausa começa pelo grupo e retomada termina nele. Reserva financeira cobre até150% do orçamento diário. Valores decimalstring preservam centavos sem ponto flutuante.

Relatório adAnalytics CAMPAIGN/ALL valida pivot/conta/moeda e soma costInLocalCurrency exato; datas/limite diário UTC. Resultado vazio é ambíguo e não vira gasto zero. Descoberta autenticada de posts e localidades, editor guiado e testes reais do worker/API/Chromium integrados. Somente post existente, sem criação orgânica implícita ou upload. Acesso/scopes do app e permissões finais são validados pelo provedor; não houve conta Ads real. Veja [escopo atual](../REPORTING-NATIVO.md).

---

As seções abaixo registram a investigação histórica e seus bloqueios anteriores; não descrevem o estado atual.

# LinkedIn Ads — bloqueio de contrato verificado em 12/11/2026

Estado: consulta autenticada de contas existente; publicação, controle e métricas de campanha ainda não implementados no produto. Nenhuma capacidade foi habilitada e nenhuma operação externa foi executada nesta revisão.

[Documentação oficial de campanhas](https://learn.microsoft.com/en-us/linkedin/marketing/integrations/ads/account-structure/create-and-manage-campaigns?view=li-lms-2026-10) foi consultada por HTTPS com as configurações herdadas e TLS mantido. O proxy recusou o túnel (`CONNECT 403`), portanto não houve resposta do serviço de documentação. O [registro de acesso](MICROSOFT-LINKEDIN-SNAPCHAT-EVIDENCE.json) preserva a URL e o resultado. Como não houve conteúdo, nenhum hash de schema foi fabricado.

A versão `202610` indicada no conector de leitura atual não comprova automaticamente o contrato de escrita da mesma API. O código existente consulta contas; não há evidência nesta revisão para inventar payload de Campaign Group/Campaign/Creative, objetivo, formato ou status de publicação.

Pendência externa específica: permitir `learn.microsoft.com` na política de rede e revalidar a documentação oficial. Credenciais da conta pessoal do mantenedor não são necessárias para esse passo. Tokens/senhas não devem ser enviados no chat.

Após obter a fonte, completar o dossiê BASE-02 antes do compilador: versão/API, `LinkedIn-Version` e Rest.li, URNs reais de conta/organização, scopes e acesso do app, objetivos/formatos, hierarquia e modo de criação segura, units de budget/bid/spend, moedas/fusos/janelas, semântica de erros/parcialidade/reconciliação e reporting. Campanha, grupo e criativo exigem identidades e aprovações próprias. Conteúdo orgânico ou postagem patrocinada não será criado implicitamente.

A integração ao produto ainda requer especificação nativa, recursos/mídia, revisão/aprovação, reservas, jobs/etapas duráveis e resultados por destino, observação e coleta com proveniência. Consulta de conta não é uma autorização de publicação. Homologação externa só pode ser alegada após execução em conta voluntária autorizada, com recursos/limites e evidência sanitizada definidos.

## Fonte alternativa oficial examinada em 13/11/2026

O cliente oficial [linkedin-api-python-client](https://github.com/linkedin-developers/linkedin-api-python-client/tree/6331e52f5ea59b326447efa67a9bf925ed2d9ec7) foi consultado. O README o descreve como um cliente fino do protocolo Rest.li; o exemplo de campanha encontrado faz batch GET de grupos e usa a versão histórica202302. Não fornece o contrato atual de criação de campanha/criativo, controle e relatórios da versão202610 usada na conexão. Esse exemplo não foi executado, nem seus IDs aleatórios ou logging de requisições copiados para o produto. O repositório MicrosoftDocs/linkedin retornou404 nesta consulta. O acesso ao portal oficial continua necessário para completar os contratos.
