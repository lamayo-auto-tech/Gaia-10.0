# Continuação dos sete publicadores — relatórios nativos

Código posterior ao instalador 1.3.1, na branch `feature/gaia-0.7-reconstrucao`, schema 0016. Esta entrega de código não conclui as sete integrações, não inclui novo executável e não representa homologação com contas Ads reais.

| Rede      | Implementação disponível no código                                                                           | Restante                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Pinterest | CONSIDERATION com Pin existente, hierarquia pausada, pausa/retomada/orçamento e métricas UTC                 | Outros formatos, upload e públicos ampliados                                            |
| Microsoft | Search RSA pausado e controles; Reporting v13 assíncrono com impressões, cliques e Spend exato em micros/UTC | Outros formatos, recursos ampliados e homologação real                                  |
| Amazon    | Sponsored Products manual pausado e controles; SPv3 assíncrono com impressões/cliques regionais por perfil   | Unidade de cost e fuso dos buckets não comprovados; custo/fuso null e coleta incompleta |
| TikTok    | Conexão/conta e preparadores restritos existentes                                                            | Publicação integrada, recursos elegíveis, controles e relatórios                        |
| Spotify   | Conexão e conta                                                                                              | Publicação, recursos, controles e relatórios                                            |
| LinkedIn  | Conexão e contas                                                                                             | Publicação, recursos, controles e relatórios                                            |
| Snapchat  | Conexão e conta                                                                                              | Publicação, recursos, controles e relatórios                                            |

## Fluxo implementado nesta continuação

Em Publicadores nativos, selecione um destino publicado Microsoft/Amazon, escolha Coletar métricas e uma janela histórica de até 90 dias completos. A revisão mostra conta, moeda e fuso do relatório separadamente do fuso cadastrado da conta. Confirmar cria um job com intenção e recibo duráveis; um pedido reconhecido é consultado novamente sem outra submissão.

O progresso informa espera e próxima consulta. Reinício e lease expirado retomam somente um ticket conhecido; submissão sem resposta permanece incerta. Falha de leitura usa espera limitada e respeita Retry-After; falha terminal não produz zeros nem outro pedido. Prazo local de 24h. Uma coleta não ocupa a trava financeira: pausa continua disponível. Encerrar a coleta é uma ação local; não cancela o relatório remoto, e um novo pedido exige nova revisão/aprovação. Nenhuma escrita financeira incerta é reenviada automaticamente.

Microsoft exige sucesso completo, scope/IDs/moeda e um CSV Summary válido. Spend decimal é convertido com BigInt; Pending/arquivo inválido não viram ausência de gasto. Amazon exige metadados correspondentes e GZIP_JSON limitado, preserva números lexicalmente exatos e deduplica campanha/grupo/data. A interface mostra custo/fuso indisponíveis sem assumir zero, micros ou UTC. Esses dados ainda não alimentam uma agregação financeira unificada de nove redes.

Downloads HTTPS não recebem credenciais do provedor, não seguem redirects nem persistem URL assinada. Limites: 8MiB comprimidos/32MiB expandidos. Validação de DNS e exceção administrativa restrita ao proxy estão no [ADR012](adr/012-relatorios-nativos.md). Restauração preserva recibos, invalida aprovações/sessões e não retoma automaticamente chamadas externas; prefixo 0015 recebe os novos defaults.

## Evidência e contratos

[Registro de validação](VALIDACAO-REPORTING-NATIVO.json). As suítes usam PostgreSQL/API compilada, Chromium e transportes de provedor controlados nos testes. Download HTTPS real de um documento oficial Microsoft foi verificado por SHA-256; isso valida transporte de rede, não uma conta Ads.

Fontes oficiais fixadas: [Microsoft](providers/MICROSOFT-DOCS-SOURCE.json), [Amazon](providers/AMAZON-SP-V3.md), [TikTok](providers/TIKTOK-SMARTPLUS-2026-11-12.md), [Spotify](providers/SPOTIFY-ADS-2026-11-12.md), [LinkedIn](providers/LINKEDIN-ADS.md) e [Snapchat](providers/SNAPCHAT-ADS.md).

## Bloqueio restante

Em 13/11/2026 a política ativa da nuvem ainda é revisão 1, sem os seis domínios documentais salvos no rascunho. Os portais retornam CONNECT403 antes de fornecer documentação. As fontes oficiais alternativas acessíveis não completaram os schemas de recursos/publicação das quatro redes nem unidade/fuso de reporting Amazon. Não habilitar publicação com payload suposto nem inferir custo de outro produto Amazon.

Para remover o bloqueio de pesquisa, aplicar e salvar a rede e publicar o ambiente pelos controles da plataforma: `business-api.tiktok.com`, `developer.spotify.com`, `developers.snap.com`, `learn.microsoft.com`, `advertising.amazon.com`, `developers.pinterest.com`. As ferramentas desta sessão salvam rascunhos, mas não aplicam ou publicam. Isso não requer enviar tokens no chat. Depois da aplicação, revalidar os portais, fixar os contratos recebidos e completar adaptadores/recursos/testes antes de anunciar publicação ou gerar outro instalador. Homologação externa exige conta voluntária autorizada e limites explícitos no produto.
