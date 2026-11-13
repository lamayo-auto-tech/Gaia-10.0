# ADR 009 — identidade e inventário externo durável

Decisão: inventário de leitura separado de planos e da publicação. A migração aditiva 0013 não altera 0001–0012 nem cria planos para campanhas externas.

## Identidade e autoridade

Contas e campanhas têm UUIDs locais estáveis e unicidade por workspace/provedor/realm/ID externo. Meta, Google e Pinterest usam o realm global explicitamente definido pelos adaptadores de seus endpoints globais. Não há backfill especulativo nem realm inventado para outras redes. Uma credencial é um grant vinculado à conta, com versão e horário próprios; duas credenciais não duplicam a identidade externa.

Leitura não autoriza adoção/publicação. O inventário apenas associa planos quando provedor, conta e campanha externa coincidem com vínculos já persistidos; não modifica esses planos. Não fornece orçamento, gasto ou métricas sem fonte correspondente.

## Execução

POST explícito registra job idempotente antes da rede; GET lê somente PostgreSQL. Uma execução ativa por conta compartilha a coleta entre abas/grants. Worker processa uma página por claim, com lease/fencing, verificação de sessão/membership e versão da credencial antes e depois da rede. Checkpoints de paginação são persistidos e retomáveis. Não mantém transação aberta durante HTTP.

Uma página inválida, loop de cursor, falha ou limite não confirma cobertura completa nem apaga campanhas antigas. Após sucesso integral, registra cobertura do escopo oferecido pelo provedor: campanhas não removidas no Google e listagem padrão Meta/Pinterest. Isso não promete inventário atômico nem acesso a todas as contas/estados do gerenciador. Ausência numa listagem não equivale a exclusão. UI distingue contagem local, páginas, completude e observações antigas.

Limites iniciais: 100 campanhas/página, 50 páginas/job e 100 itens/página local. Releituras após lease são seguras por serem consultas; resultados de um worker antigo não podem avançar o checkpoint. Escritas financeiras futuras exigirão operação-pai, especificação nativa, aprovação, limites e reconciliação próprios.

## Preservação e validação

RLS forçada e FKs compostas incluem workspace/provedor/conta. Restore atual preserva contas, grants, jobs e inventário; prefixes legados exatos iniciam essas tabelas vazias. Consultas queued/running restauradas são encerradas com SESSION_EXPIRED; os registros observados permanecem preservados. Uma nova consulta exige sessão válida e solicitação explícita. Testes devem exercitar paginação real por transporte controlado, deduplicação entre grants, restart/fencing, rotação/revogação, conta estrangeira, parcialidade, ausência e upgrade/restore.
