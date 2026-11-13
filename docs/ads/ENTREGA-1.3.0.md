# GAIA 1.3.0 — inventário e operações em lote

Esta versão leva ao desktop os recursos preparados após a 1.2.0. O [manifesto de distribuição](../installer-gaia-1.3.0.json) registra a origem exata, SHA-256, tamanho e link imutável. Upload e download LFS em armazenamento vazio foram confirmados por tamanho e hash.

## Recursos desta atualização

- **Inventário externo:** consulta explícita de campanhas Meta, Google e Pinterest, inclusive criadas fora do GAIA. Contas têm identidade própria, separada das credenciais que dão acesso a elas. Duas conexões da mesma conta compartilham a consulta ativa e não duplicam a identidade local.
- **Consulta durável:** fila, paginação, checkpoints e leases persistidos, validação de conta/credencial e cobertura por consulta. Falha, resposta inválida, loop de cursor ou limite de páginas preservam observações antigas e não confirmam ausência, zero ou exclusão. São até 50 páginas de 100 campanhas por solicitação; a visualização local também é paginada.
- **Operações em lote:** seleção explícita dos destinos de até 20 planos gerenciados distintos Meta/Google. Pausa, retomada, mudança de orçamento e coleta de métricas passam por revisão, aprovação e pelo motor de políticas existente.
- **Aprovação protegida:** confirmações de filhos cifradas, vínculo ao ator/sessão/seleção, validade limitada e consumo único. A repetição com a mesma chave após perda de resposta não cria outro job. Versões, credenciais, permissões e exposição financeira são revalidadas na confirmação.
- **Resultados por plano:** itens bloqueados não apagam os elegíveis; a interface mostra fila, execução, falhas, incerteza e cancelamento. Incerteza tem prioridade no estado agregado. O cancelamento só confirma interrupção quando o motor comprova que nada foi enviado.
- **Dados e recuperação:** migrations aditivas 0013 e 0014, RLS e chaves compostas por workspace. Backup preserva inventário, observações, operações e filhos. Restore invalida sessões e aprovações, cancela jobs de escrita ainda não enviados e conserva incertezas; novas consultas externas exigem sessão válida e solicitação explícita. Prefixes legados exatos permanecem suportados.
- **Interface:** navegação para Inventário externo e Operações unificadas, seleção de contas/destinos, revisões legíveis e detalhes técnicos expansíveis. Aparência, temas, contraste, foco, movimento reduzido e layout responsivo da versão anterior preservados.

## Limites do suporte

O inventário cobre Meta, Google e Pinterest nos escopos de listagem oferecidos pelos seus adaptadores. Não comprova uma visão atômica de todas as campanhas do gerenciador. Campanhas externas continuam somente para leitura; não são adotadas automaticamente nem recebem controles de publicação.

Cada filho da operação em lote ainda corresponde ao job legado de um plano. Os destinos internos desse plano compartilham a execução; a independência nativa entre destinos continua pendente. O lote não amplia os formatos Google/Meta implementados nem contorna limites/aprovações. Enqueue, confirmação de efeito, moderação, entrega e cobrança são estados diferentes.

Os sete publicadores completos para TikTok, Spotify, Pinterest, Microsoft, LinkedIn, Snapchat e Amazon continuam em desenvolvimento. As conexões e os helpers nativos já existentes não equivalem a esses publicadores. Inventário das demais redes, adoção externa, codecs e execução nativos por destino, mídia adicional, reconciliação completa e outbox/SSE continuam no plano de evolução.

O dashboard inicial mantém o escopo de campanhas vinculadas ao GAIA e os fatos Meta/Google com proveniência. Consultar registros locais não faz uma nova coleta remota. O aplicativo fechado não monitora as plataformas e a atualização da tela não garante faturamento instantâneo.

## Evidência e distribuição

Os testes usam PostgreSQL, HTTP e Chromium reais. Respostas de provedores controladas são exclusivas dos testes; não há dados de demonstração no produto. Na versão1.3.0 passaram13 testes de unidade/contrato,120 funcionais e14 desktop Linux, sem falhas/pulos. A seleção de cobertura passou117 testes, com97,83% linhas e84,10% ramos. Após ajustar a escolha do navegador nos dois runners novos,8 casos relacionados passaram novamente. [Registro desta versão](VALIDACAO-1.3.0.json).

O pacote foi gerado do checkpoint limpo `159d2b6edba3fb5ae37736f7bfbc3ffbe3ad2af7`. Conteúdo NSIS, versão real do instalador, arquivos Windows x64, migrations e módulos foram inspecionados. O download LFS em armazenamento vazio confirmou o SHA-256 `bec04a2eb860ad526a94240186d6f5dd3c9de7a239cb67bd5f6d28ced113aea7` em 154469819 bytes. Execução no Windows, assinatura digital e homologação em contas Ads reais não são presumidas pelos testes Linux ou pela inspeção do arquivo.
