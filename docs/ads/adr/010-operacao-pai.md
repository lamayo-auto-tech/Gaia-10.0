# ADR 010 — operação-pai e aprovação de lote gerenciado

Implementar controles em lote por operação-pai sem transformar o inventário de leitura em autorização de escrita. O primeiro codec de filhos reaproveita os jobs e aprovações do motor existente para planos gerenciados; novos publicadores precisam de codecs nativos próprios antes de serem habilitados.

A revisão declara ação, planos, versões e seleção explícita de destinos. Uma seleção contém até 20 planos distintos; todos os IDs precisam pertencer ao workspace. Cada plano gera sua revisão existente sob savepoint. Bloqueio de política em um item não fabrica sucesso nem remove os itens elegíveis. A revisão da operação-pai vincula ator, sessão, seleção, expiração e envelopes cifrados das confirmações de filhos; tokens não são armazenados em claro em jobs ou respostas de leitura.

Confirmar o lote consome a revisão-pai uma vez e persiste operação, filhos e enqueues na mesma transação local. Cada enqueue revalida política, credencial, versões, limites e exposição usando a lógica atual. Savepoints preservam resultados por filho quando outro é bloqueado no momento da confirmação. Jobs existentes, incertos ou concluídos não são reenviados automaticamente.

O primeiro agrupamento é por plano e preserva explicitamente o escopo legado dentro de cada plano. Não permite dois filhos concorrentes para o mesmo plano e não promete independência entre os destinos internos de um job legado. A evolução para codecs por destino nativo deverá substituir essa restrição sob novos testes e reservas, não remover o bloqueio por uma alteração de enum.

GET deriva os estados dos filhos: fila/execução, completo, parcial, atenção por incerteza, falho ou cancelado. Enqueue não significa efeito externo confirmado, entrega ou cobrança. Cancelar o lote atua apenas sobre filhos que o motor existente ainda permite cancelar; respostas negadas/em andamento ficam explícitas. A operação continua com suas evidências, sem liberar reservas incertas.

Restore preserva operações e filhos, invalida revisões não consumidas e conserva a transformação de jobs que já existe no produto: queued cancelados, running incertos e revalidação antes de qualquer nova operação. Migrations são aditivas e prefixes antigos exatos iniciam as novas tabelas vazias. Testes precisam cobrir filhos mistos, replay, versões alteradas, limites compartilhados, escopo, RLS, cancelamento, incerteza e round-trip.
