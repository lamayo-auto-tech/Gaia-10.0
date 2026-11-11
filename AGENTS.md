# GAIA local development

Use this isolated checkout. Do not create a worktree unless the user requests it.
Keep React, TypeScript, Express and PostgreSQL. Docker Compose remains available for development. The Windows desktop product
bundles Electron and PostgreSQL and requires no separately installed Docker or Node.js. Marketing and AI capabilities are not implemented in M0 and must
never be simulated in production. Implement only the approved milestone.

Use root package scripts and the frozen npm lockfile. Read docs/operations.md
before migrations or recovery. Preserve existing databases and user files; do not
reset a database or remove volumes to make checks pass.

OpenAPI in shared/contracts/openapi.yaml is the HTTP contract source. Generate the
client and validate actual responses. Exercise the compiled production image.
Fixtures and artificial business data belong only in tests. Never log credentials,
connection strings, request bodies or unfiltered errors. The user now authorized building the functional flows in sequence: campaign management, advertising account connections, then the AI assistant. Continue through these flows without milestone confirmation prompts. External publication/spend and provider validation require real configured credentials and user-defined resource limits; never simulate success.

## Checkpoints e publicação contínua

Na tarefa de reconstrução, registre alterações coerentes por commit e push na
branch de trabalho, inclusive checkpoints incompletos. Confirme cada SHA com
`git ls-remote` antes de declarar publicação. Não use force push nem integre à
master sem autorização específica. Revise arquivos selecionados, não publique
segredos/dados locais e mantenha docs/continuidade/ESTADO-ATUAL.md atualizado.
Publique antes de testes longos, ao mudar de frente e antes de encerrar; durante
implementação prolongada, busque intervalo máximo de dez minutos. Se push
falhar, informe o bloqueio e priorize restabelecer persistência.

## README da página principal

O usuário solicitou manter o README principal do GitHub atualizado junto das novas entregas: download atual, novidades, recursos disponíveis e roadmap separados. A atualização apenas de README.md na master está autorizada para essa finalidade; preserve todos os outros arquivos dessa branch. Use links para a branch de desenvolvimento quando os arquivos citados não existirem na master. Isso não autoriza integrar o código da aplicação à master. Confirme o SHA remoto e preserve o histórico. A interface e o instalador devem mostrar GAIA e uma versão convencional, sem rótulos de teste ou Versão Final; falhas devem ter orientação para o usuário e detalhes técnicos separados para suporte.
