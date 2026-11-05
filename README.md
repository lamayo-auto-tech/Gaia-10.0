# GAIA — aplicativo Windows e fundação M0

React/TypeScript, Express e PostgreSQL. O aplicativo Windows inclui seus runtimes;
Docker Compose continua disponível para desenvolvimento. M0 entrega instalação
reproduzível, migração versionada, API operacional com contrato, frontend de estado
real, conexão pg-boss, processos monitorados e recuperação básica criptografada.

**M0 não implementa login, campanhas, integrações, métricas ou automação.** Essas
rotas não são expostas. Dados e telas demonstrativos foram retirados do produto.
API e dados legados não são migrados automaticamente; veja o runbook.

## Windows — baixar, instalar e abrir

O instalador **`gaiaexecutavelwd.exe`** fica na raiz deste repositório.
Abra-o, conclua a instalação e use o atalho **GAIA**. Não é necessário instalar
Docker, Node.js, PostgreSQL ou ferramentas de desenvolvimento separadamente.
Suporta Windows 10/11 de 64 bits. A primeira instalação e execução usam os
componentes incluídos no arquivo, sem download de runtimes.

Seus dados ficam em `%APPDATA%\GAIA`, separados dos arquivos do programa.
Atualizações e desinstalação preservam essa pasta. Não exclua essa pasta para
resolver erros. Veja [o guia Windows](docs/windows-desktop.md).

## Desenvolvimento

## Requisitos

- Docker Engine e Docker Compose v2.
- Node 24 e npm 11 para desenvolvimento/testes no host.
- Linux ou WSL2 para os comandos de certificados/recovery verificados aqui.
- Chromium e `certutil` (pacote NSS tools) para E2E local; CI usa Playwright.

## Instalar e executar

```sh
npm ci
npm run contracts:check
npm run local:init
npm run local:up
npm run local:ca
npm run local:trust
```

`local:init` cria `.local/runtime.env` e chave de backup privados, sem imprimir seus
valores ou substituir arquivos existentes. O projeto `gaia-m0` usa banco/volumes
próprios, não o banco anterior. Somente HTTPS local na porta 8443 é publicado;
PostgreSQL/API ficam internos. A CA gerada é para desenvolvimento local. O comando
`local:trust` adiciona somente essa CA às lojas NSS do usuário; não desativa TLS.
Outros navegadores/dispositivos precisam confiar explicitamente nessa CA.

No painel HTTPS de localhost, use “Verificar novamente”. API e dependências são
consultadas de verdade; banco indisponível retorna erro, nunca dados substitutos.

```sh
npm run local:logs
npm run local:down
```

`down` preserva volumes. Não use `down -v` como solução de instalação.

## Verificações

```sh
npm run check
npm run format:check
npm run test:stack
```

`test:stack` requer imagens construídas por `local:up`, sobe **gaia-m0-test**
isoladamente, publica PostgreSQL de teste somente em 127.0.0.1:55432, confia na CA
de teste e executa integração PostgreSQL/fila/restore e E2E HTTPS no navegador.
Durante o ensaio ele para/reinicia apenas o banco do projeto de teste. Volumes de
teste são retidos; não há anúncio, mensagem ou chamada de integração externa.

Em ambiente gerenciado, Docker/rede/localhost podem exigir execução fora do
sandbox de comandos. Preserve proxy, CA e validação TLS. O build aceita a CA
pública por secret BuildKit, sem gravá-la na imagem.

## Contrato e recuperação

OpenAPI 3.1: `shared/contracts/openapi.yaml` (JSON é um subconjunto válido de YAML).
Tipos gerados: `client/src/api/generated/schema.ts`. Rotas operacionais:

- `GET /api/v1/health/live`: processo em execução.
- `GET /api/v1/health/ready`: versão/checksum do schema e schema de fila verificados.

Erros são `application/problem+json`, RFC 9457. Veja
[operações](docs/operations.md), [migrações](docs/migration-runbook.md),
[decisões e dependências](docs/architecture.md) e [changelog](CHANGELOG.md).

⚠️ Esta entrega interrompe a compatibilidade com as rotas, contas e fluxos de
demonstração anteriores. Dados existentes são preservados, mas a adoção deles
exige o marco de segurança e um plano de migração aprovado. Não há autenticação
nem autorização de operações financeiras em M0.

Evidências desta entrega: [relatório M0](docs/M0-delivery.md) e
[rastreabilidade dos 140 achados](docs/M0-traceability.md).
