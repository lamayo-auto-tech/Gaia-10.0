# ADR 011 — execução nativa por destino

Os novos publicadores usam especificações discriminadas e destinos próprios, sem ampliar o Blueprint legado por coerção. Cada destino guarda conta, realm, grant/versão e configuração nativa; aprovação vincula sessão, versões de destino/política/credencial, contexto verificado e reserva conservadora. Inputs nativos não conferem publicação enquanto não houver contrato e adaptador completos.

Revisão faz leituras remotas fora de transações. Confirmar persiste aprovação consumida, job, reserva e auditoria sob lock do workspace. Trabalhador revalida autoridade, versões e fencing antes de cada envio. Cada mutação remota tem intent/hash durável antes de enviar e receipt contextualizado depois. Lease expirado de escrita vira incerto, nunca fila automática. Receipts recebidos após perda de autoridade são preservados como evidência sem autorizar outra etapa.

Publicação cria hierarquia desabilitada/pausada conforme contrato nativo. Ativação exige revisão separada. Exposição por destino, moeda e conta é incluída também nos limites do motor legado; limites não ignoram reservas nativas. Lifetime reserva o valor completo; provedores com sobre-entrega conhecida podem exigir reserva superior ao nominal. Pausa confirmada e observada pode zerar exposição atual; incerteza conserva reserva. Não prometer teto de cobrança remoto.

Restore preserva destinos/jobs/receipts/observações e invalida revisões/sessões. Queued cancela antes do envio; running vira incerto. Prefixes exatos anteriores iniciam estruturas ausentes vazias. Catálogo informa apenas operações implementadas; ausência de schema completo não autoriza inferir payload de exemplos ou habilitar botões de publicação.
