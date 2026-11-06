# ADR — ações duráveis e aprovação

Manter monólito modular, PostgreSQL e runtime desktop existentes. Jobs de negócio
usam tabela transacional com lease e SELECT FOR UPDATE SKIP LOCKED, junto da outbox
na mesma transação que consome a aprovação. Evita a janela entre confirmar a ação
e enfileirá-la. A fila operacional pg-boss existente continua independente.
Não se adiciona Redis nem se troca framework.

A coordenação usa funções SECURITY DEFINER, search_path fixo, EXECUTE restrito ao
papel interno de autenticação. A operação de negócio abre contexto RLS do ator e
espaço originais e verifica sessão/membership atuais. Credenciais não entram no job.
Cada escrita externa tem etapa persistente antes do envio e external_id depois.
Etapa enviada sem resultado confirmado após interrupção fica incerta, impedindo
nova criação até reconciliação. Leituras e alterações idempotentes podem ter retry
limitado com backoff; criação com resultado incerto não é repetida automaticamente.

Aprovação tem hash do payload normalizado, prazo, ator, versão do plano, política e
credencial. O worker revalida antes de agir. Mudança de versão, revogação ou kill
switch cancela ações ainda não enviadas. Controle local de orçamento verifica o
orçamento configurado; não é garantia de teto físico da fatura do provedor, que
possui regras próprias de distribuição e atribuição de gasto.
