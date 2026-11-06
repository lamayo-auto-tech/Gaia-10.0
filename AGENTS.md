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
