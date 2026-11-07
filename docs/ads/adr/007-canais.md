# ADR 007 — habilitação gradual por canal

Estado: **arquitetura aprovada pelo usuário na Fase 3**; implementação por marcos. Este registro não comprova a entrega de todos os recursos propostos. Data: 06/11/2026.

## Contexto

Meta e Google já têm implementação parcial no GAIA; TikTok e Spotify possuem evidência oficial de APIs, mas não conector nem autorização comprovada nesta instalação. Os portais/contrato vivo ainda dependem da configuração de rede.

## Decisão proposta

Acesso e operação ficam bloqueados até satisfazer contrato, implementação, configuração, autorização e validação necessários. Habilitar capabilities específicas, não o provedor inteiro por um switch. Preservar a priorização TikTok/Google/Spotify e integrações existentes; escolher a sequência detalhada na fase de roadmap. Candidatos adicionais exigem priorização explícita.

## Alternativas e trade-offs

Declarar suporte a toda rede porque há SDK confunde viabilidade com produto. Criar uma conexão visual/stub contraria o escopo. Flags/grants/evidências permitem entrega gradual sem falsa promessa, ao custo de mostrar pendências ao usuário.

## Validação e retorno seguro

Gate de liberação inclui revisão de payload/estado financeiro, testes com fixtures isoladas, cenários de falha e homologação autorizada conforme a operação. Spotify exige verificar OpenAPI/catálogo atual; TikTok exige confirmar criação segura e fluxo de anunciante. Rollback bloqueia novos envios e preserva leitura/reconciliação; não presume desfazer anúncios.
