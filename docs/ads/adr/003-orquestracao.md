# ADR 003 — operação coordenada e reconciliação por destino

Estado: **arquitetura aprovada pelo usuário na Fase 3**; implementação por marcos. Este registro não comprova a entrega de todos os recursos propostos. Data: 06/11/2026.

## Contexto

Plataformas são independentes. Timeout de escrita pode ocorrer depois da criação do anúncio. O GAIA já conserva etapas confirmadas e bloqueia resultados incertos.

## Decisão proposta

Criar uma operação com seleção/versões aprovadas e execução durável por destino. Persistir intenção antes do envio e IDs depois da confirmação. Agregar resultados sem esconder parcialidade. Retry de rejeição conhecida requer política/revisão aplicável; criação incerta exige reconciliação por capacidade oficial. Cancelar apenas o que ainda pode ser interrompido.

## Alternativas e trade-offs

Uma transação distribuída/rollback completo não é oferecida pelas plataformas. Repetir toda a operação facilita implementação, mas duplica recursos e risco financeiro. Coordenação por destino tem mais estados e exige uma UX clara, porém preserva evidências e controle.

## Validação e retorno seguro

Testar um destino concluído e outro rejeitado/incerto, reinício entre envio e gravação, clique duplo, confirmação expirada e cancelamento com chamada em andamento. Compensações só as previamente autorizadas; jamais declarar reversão de gasto. Desligar novos envios preservando a reconciliação.
