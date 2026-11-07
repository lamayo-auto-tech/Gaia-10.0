# ADR 004 — preservar jobs e leases no PostgreSQL

Estado: **arquitetura aprovada pelo usuário na Fase 3**; implementação por marcos. Este registro não comprova a entrega de todos os recursos propostos. Data: 06/11/2026.

## Contexto

A distribuição atual usa marketing_jobs/marketing_steps e funções SQL com SKIP LOCKED, token de lease e heartbeat. Pg-boss do laboratório M0 não é o executor de Ads.

## Decisão proposta

Estender a fila SQL existente com referências de destino/operação e intenções/reservas na mesma transação local. Operações de rede ficam fora da transação. O worker revalida autorização e mantém lease antes/durante execução; lease expirado após envio de escrita gera incerteza. Concorrência e backoff devem ser limitados e testados por provedor/conta.

## Alternativas e trade-offs

Adicionar outro broker ou serviço externo exige operação/migração e aprovação sem resolver certeza remota. Só polling em memória perde trabalho ao fechar o aplicativo. Preservar PostgreSQL reduz mudanças de infraestrutura, ao custo de atenção a locks, índices e capacidade.

## Validação e retorno seguro

Testar exclusividade de claims, heartbeat, encerramento, recuperação de leases e prevenção de duplicatas. Não anunciar capacidade SaaS baseada em cargas locais. Manter modo legado para jobs compatíveis e interromper novos claims com desligamento controlado.
