# ADR 002 — capabilities e contratos por provedor

Estado: **arquitetura aprovada pelo usuário na Fase 3**; implementação por marcos. Este registro não comprova a entrega de todos os recursos propostos. Data: 06/11/2026.

## Contexto

Existência de API, implementação e acesso da conta são situações distintas. A mesma ação pode não ser suportada ou ter efeitos financeiros diferentes em cada plataforma.

## Decisão proposta

Registro explícito por operação: evidência/fonte/data, versão/hash do contrato, suporte, implementação, requisitos, acesso contextual e efeito financeiro. Compiladores e adaptadores isolam payloads, erros e status. Preservar o transporte com hosts fixos e tratamento seguro; adicionar um domínio não basta para suportar uma API.

## Alternativas e trade-offs

Um booleano supported ou uma lista fixa de provedores seria simples, mas habilitaria funções sem condições reais. Descoberta dinâmica irrestrita aceitaria drift de contrato. O registro versionado exige manutenção; falha fechada preserva segurança quando falta evidência.

## Validação e retorno seguro

Testar que função ausente ou acesso revogado produz estado real, sem botão funcional/sucesso fictício. Não habilitar TikTok/Spotify pela documentação encontrada apenas. Desabilitar capability afetada sem remover contas ou campanhas.
