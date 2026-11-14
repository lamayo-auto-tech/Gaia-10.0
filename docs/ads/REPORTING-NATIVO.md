# Sete integrações nativas — código1.4.0

Código na branch `feature/gaia-0.7-reconstrucao`, schema0016. As sete redes têm um formato inicial integrado no motor/API/interface. Não equivale a todos os formatos de cada rede, homologação Ads real ou deploy já realizado. O executável1.3.1 é anterior a este código; nenhum pacote1.4.0 foi disponibilizado nesta etapa.

| Rede      | Formato inicial              | Recursos e publicação                                                                              | Métricas/gastos                                                                                      |
| --------- | ---------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Microsoft | Search RSA                   | Conta/segmentação e textos validados; campanha/grupo/anúncio pausados                              | Reporting v13 assíncrono, CSV/ZIP, impressões/cliques/Spend exato em micros, UTC                     |
| Amazon    | Sponsored Products manual    | Perfil regional e produto já observado no perfil; campanha/grupo/anúncio/keywords PAUSED           | SPv3 assíncrono por campanha, impressões/cliques/cost decimal exato, moeda explícita, fuso do perfil |
| Pinterest | CONSIDERATION                | Pin existente pertencente à conta, localização, árvore PAUSED                                      | Contadores exatos e gasto em micros, UTC                                                             |
| TikTok    | TRAFFIC, SINGLE_VIDEO manual | Vídeo/capa/identidade existentes e elegíveis para TikTok, regiões disponíveis; três níveis DISABLE | BASIC/AUCTION_CAMPAIGN, moeda explícita e fuso da conta                                              |
| Spotify   | Áudio de até30s              | Áudio/imagens/logo READY existentes, país e idade; raiz vazia pausada antes dos filhos OFF         | Aggregate totals CAMPAIGN, UTC, SPEND decimal convertido exatamente                                  |
| LinkedIn  | Post patrocinado existente   | Conta, organização/post público, localidade/idioma; Campaign Group→Campaign→Creative PAUSED        | adAnalytics CAMPAIGN/ALL, costInLocalCurrency exato, UTC                                             |
| Snapchat  | WEB_VIEW existente           | Criativo e mídia READY da conta, país/idade; campanha/squad/ad PAUSED                              | TOTAL, impressões/swipes/gasto em micros, UTC; swipes rotulados swipe-ups                            |

Todos os formatos acima incluem revisão/aprovação, envio com recibos duráveis e confirmação, pausa/retomada/alteração de orçamento. A aprovação é vinculada ao usuário/sessão/versões/credencial/conta; cada escrita é novamente validada e cercada pelo lease. A interface converte o valor de orçamento em moeda para a unidade nativa com aritmética inteira; não trata orçamento nativo como unidades Google/Meta.

LinkedIn reserva até150% do orçamento diário, conforme a regra de entrega da rede. TikTok inicial suporta USD/BRL, mínimo diário50 na moeda e somente tráfego manual; Smart+ continua indisponível. Snapchat usa swipe-ups no campo normalizado de cliques e mostra esse significado na interface. Janelas e fusos são explícitos. Dados sujeitos a revisão não são rotulados como faturamento final; ausência/ambiguidade de dados não vira gasto zero.

## Seleção e validação

Publicadores nativos oferece editor guiado e consulta autenticada de recursos por integração/conta. Somente IDs observados no contexto autorizado são apresentados; listagens truncadas são sinalizadas. URLs de mídia assinadas e tokens não são devolvidos. Recursos são revalidados na revisão e no worker, inclusive propriedade/estado/formatos; listar um recurso não autoriza publicação. A opção JSON permanece nos detalhes avançados.

O recorte inicial reutiliza assets existentes nos provedores. Upload de vídeo/áudio, outros formatos/objetivos e públicos avançados não estão incluídos. Microsoft Search usa texto, não um seletor de mídia. Amazon não inventa produto a partir de uma URL: exige anúncio de produto já observado no perfil. Um recurso fora da página validada não é presumido pertencente à conta.

## Falhas e resultados incertos

IDs reconhecidos são persistidos antes de consultas posteriores que possam falhar. Uma escrita sem resposta ou com confirmação contraditória permanece incerta; não há retry automático ou criação de um anúncio substituto. O usuário confere os recursos no provedor antes de resolver a situação. Reconciliação ampliada de hierarquias parcialmente criadas continua no roadmap; não afirmar que um timeout comprova falha remota.

Microsoft/Amazon usam intenção e ticket de relatório duráveis, polling agendado, Retry-After e prazo local24h. Um ticket conhecido é reutilizado mesmo se um upgrade mudar o corpo/hash do pedido; não é submetido outro implicitamente. Pausa financeira continua disponível enquanto a coleta aguarda. Encerrar a coleta é local, não cancela o relatório remoto, e outro pedido exige nova revisão/aprovação.

Downloads HTTPS de relatórios não recebem credenciais, não seguem redirects e não persistem URLs assinadas. Limites8MiB comprimidos/32MiB expandidos; DNS/IP público e exceção administrativa do proxy estão no [ADR012](adr/012-relatorios-nativos.md). Amazon solicita somente groupBy campaign, valida moeda e metadados e deduplica campaign/date; não mistura granularidades campaign/adGroup. Restauração preserva recibos e invalida autorizações, sem reiniciar automaticamente efeitos externos.

## Fontes e validação

O bloqueio CONNECT403 dos portais é histórico: o usuário publicou o ambiente e os contratos agora estão acessíveis. Nenhuma configuração anterior foi reaplicada e o ambiente não foi publicado novamente. URLs/hashes obtidos estão em [CONTRACTS-ACCESS](providers/CONTRACTS-ACCESS-2026-11-13.json). A fonte TikTok usa o conteúdo oficial do portal, Spotify o OpenAPIv3 completo, LinkedIn a referência202610, Snapchat Marketing API e Amazon os guias oficiais SP/Reporting.

Testes usam PostgreSQL real, API compilada, Chromium e transportes de provedor controlados. Isso valida os casos implementados sem gasto publicitário; não é homologação real. Regressão1.4.0 e desktop em andamento. [Operação AWS](../operations-aws.md): produto web e infraestrutura preparados, deploy ainda não realizado por falta de ferramenta/identidade AWS disponível nesta sessão.
