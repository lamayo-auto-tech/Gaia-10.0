# Estado atual — reconstrução GAIA

- Objetivo: executar os requisitos de retomada e reconstrução 0.7 autorizados.
- Branch: feature/gaia-0.7-reconstrucao.
- Base: fdae461b1de1bf205c0ecc133eac3d276c176667 (0.6.0).
- Implementado: registro inicial e política de checkpoints no AGENTS.md.
- Incompleto: diagnóstico detalhado, reconstrução, novas validações, distribuição.
- Testes: apenas inspeção/fetch Git nesta base até este checkpoint.
- Migrações: nenhuma adicionada; manifesto existente termina em 0009.
- Executável: histórico 0.5.0 na branch gaia-windows-installer; não atualizado.
- Bloqueios externos: credenciais/aprovações dos provedores e validação Windows.
- Próximo passo: confirmar push, instalar lockfile, executar baseline e revisar
  comandos, destinos, reservas, OAuth, métricas e empacotamento.
- Detalhes: docs/retomada/RECONSTRUCAO-0.7.md.

## Checkpoint de correções em validação

- Revisão de comando só aparece para o plano citado na proposta.
- useAction adquire trava síncrona, além do estado visual de carregamento.
- API preserva Retry-After seguro; comando aguarda prazo antes de nova tentativa.
- Build servidor limpa apenas dist, evitando empacotar saídas de branches antigas.
- Build passou; baseline: contratos, tipos, lint, 12 testes e build passaram;
  guard no-simulation detectou arquivos compilados antigos da master. Correção de
  limpeza em validação. UI de regressão ainda executando; não é release.

- Teste UI novo expôs contagem esperada desatualizada após duas solicitações
  adicionadas ao cenário; ajustada para cinco chamadas reais. Incluído ensaio de
  espera Retry-After com relógio controlado e preservação do pedido.
- Teste de carga agora dimensiona timeout pela duração solicitada (antes 180s
  impediam executar GAIA_SOAK_SECONDS=1800) e registra commit e CPU.
- Reprodução de carga: GAIA_SOAK_SECONDS=1800 GAIA_TEST_COMMIT=$(git rev-parse HEAD)
  node --test tests/functional/load.test.mjs; somente dados locais artificiais.

## Controles financeiros — correção incremental

- Exposição por plano/moeda inclui recursos ativos/desconhecidos e jobs
  queued/running/uncertain de ativação e orçamento; máximo entre recursos e jobs
  evita dupla contagem. Redução de limites e alteração de moeda usam essa mesma
  exposição sob lock do workspace. A própria reserva não desaparece na revisão.
- Refresh de status não cancela mais jobs incertos por um único snapshot.
  Reconciliação conclusiva ainda requer evidência por operação; a interface pode
  continuar mostrando atenção mesmo com configuração remota observada.
- Quatro testes funcionais passaram (exposição, revogação em voo, rotação e
  confirmação inválida, leases/claims). Nenhuma chamada real a anúncios.
- Ainda faltam limites por conta e seleção de execução por destino; esta correção
  não conclui os requisitos financeiros completos da versão 0.7.
