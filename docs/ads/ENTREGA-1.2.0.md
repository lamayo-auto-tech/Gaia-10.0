# GAIA 1.2.0 — dashboard, proveniência e interface

Esta entrega evolui o produto local. Não conclui o plano completo de operação unificada dos nove provedores. O instalador 1.1.1 permanece preservado; a distribuição 1.2.0 está no [manifesto verificado](../installer-gaia-1.2.0.json), com origem exata, tamanho, SHA-256 e link imutável.

## Funcionalidades implementadas

- Página Início dedicada às campanhas vinculadas ao GAIA, com janela de até 90 dias, cobertura, operações recentes e abertura no Studio para revisão das ações existentes.
- Journal aditivo 0012 de coletas integrais Meta/Google. Antes da coleta, a conta é consultada para verificar identidade, moeda e fuso atuais. Cada observação mantém a integração/versão, campanha externa, janela, início lógico e término. O horário dos dados no provedor fica desconhecido quando a API não o informa.
- Deduplicação por provedor/conta/campanha externa, independentemente de plano ou credencial. Moedas e fusos ficam separados. Subtotal conhecido não é total completo; não há câmbio ou soma de atribuições/conversões entre redes.
- Uma resposta integral vazia pode confirmar zero na sua janela. Falha, paginação incompleta ou ausência de coleta não confirmam zero. Fatos legados não recebem contexto atual por inferência.
- Uma observação antiga não prevalece porque terminou depois. Coleta recente sobre parte de uma janela invalida conservadoramente o total antigo dessa janela até nova coleta integral; esta versão não recompõe livremente buckets sobrepostos.
- Backup/restore preservam o journal e a sequência; prefixes legados exatos até 0011 são aceitos sem fabricar observações. RLS, vínculos por workspace e fatos append-only preservados.
- Interface com hierarquia técnica, resumos reais, proveniência expansível, efeitos de foco/profundidade e responsividade. Temas e cores personalizadas mantêm tokens de contraste; a troca de cor é atômica para evitar contraste transitório. Preferência de movimento reduzido respeitada.
- Leitura Pinterest usa `time_zone`, conforme a descrição oficial.

## Limites que permanecem

- Escopo `gaia_managed`, até 100 planos e últimas 100 operações. Truncamento e cobertura são explícitos. Não há inventário de campanhas externas ou SSE.
- Google/Meta preservam os formatos e o motor de revisão/limites existentes. O dashboard não publica, consulta remotamente ou cria jobs como efeito de GET.
- TikTok, Spotify, Pinterest, Microsoft, LinkedIn, Snapchat e Amazon continuam conexões de consulta de contas. Ainda não possuem novos publicadores completos integrados.
- Os preparadores/parsers nativos TikTok/Pinterest/Microsoft e seus testes são fundamentos de desenvolvimento; não habilitam transporte, aprovação ou publicação. Os dossiês versionados distinguem contratos acessíveis, lacunas e bloqueios de documentação.
- Identidade canônica de contas/grants, operação-pai, reconciliação completa por destino, mídia de áudio/vídeo e os novos publicadores permanecem trabalho de implementação. O bloqueio de documentação não transforma esses itens em entregues.
- O desktop fechado não monitora as plataformas. Atualização local não garante atualidade dos relatórios nem faturamento instantâneo.

## Documentação e acesso

Os portais `developer.spotify.com`, `advertising.amazon.com`, `learn.microsoft.com`, `developers.snap.com` e `developers.pinterest.com` foram bloqueados pelo proxy durante a investigação. Domínios foram acrescentados ao rascunho do ambiente, preservando os presets. A alteração precisa ser aplicada nas configurações antes de revalidar esses acessos. Nenhum token ou conta pessoal do mantenedor foi solicitado.

A validação automática desta entrega usa PostgreSQL, HTTP e Chromium reais, com respostas de provedores controladas exclusivamente nos testes. Execução Windows, assinatura digital e homologação em contas Ads reais permanecem sem evidência. Resultados finais: 13 testes unidade/contrato, 108 funcionais e 14 desktop passaram, sem falhas/pulos. A seleção de cobertura de 105 testes passou com 97,60% linhas e 84,23% ramos. [Registro de validação](VALIDACAO-1.2.0.json).
