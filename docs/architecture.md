# Decisões concretas de M0

- Node 24, npm 11; React 18, Express 4, TypeScript e PostgreSQL 15 preservados.
  Código ESM compilado usa resolução NodeNext e extensões .js em imports locais.
- API, worker e scheduler são processos da mesma imagem, sem microsserviços.
  O transporte pg-boss 12.38.0 é real; M0 não possui handlers de marketing.
- PostgreSQL novo e separado do legado. Roles de aplicação/migration distintos;
  DDL e readiness verificáveis. M0 não implementa tenant de negócio nem RLS ainda.
- OpenAPI 3.1 em JSON/YAML, Ajv 8.20.0 com dialeto 2020-12, ajv-formats 3.0.1;
  validação de saída e erros RFC 9457. openapi-typescript 7.13.0 gera tipos;
  openapi-fetch 0.17.0 usa esses tipos. Não há DTO manual duplicado no cliente.
- Frontend mantém React/Vite/Tailwind. Bibliotecas sem consumidor, código de demo,
  OAuth legado, CryptoJS e autenticação administrativa no navegador são retirados.
  Isso não substitui a implementação de identidade do M1.
- ESLint/TypeScript/Prettier, Node test runner e Playwright são ferramentas de
  validação; não mudam o framework da aplicação. Testes substituem dependências
  somente sob tests. Integração usa PostgreSQL real, não emulação SQL em memória.
- Imagens base fixadas por digest. BuildKit recebe CA por secret público para npm
  no ambiente gerenciado; a CA da sessão não é incorporada à imagem. A CA HTTPS
  local do Caddy é independente e persistida em volume.
- Versões diretas são fixadas, lockfile coerente com workspaces e npm ci. Não foi
  usado npm audit fix forçado. Reavaliar avisos e compatibilidade em cada alteração.
- O guard anti-simulação é um detector contextual de padrões conhecidos, testado
  com casos positivos/negativos. Não prova ausência de todo comportamento falso:
  revisão, testes de semântica e integração continuam obrigatórios.
- Sem serviços/SDKs de infraestrutura externa no runtime local. Referências da
  auditoria permanecem como evidência fora do bundle; tooling global de outros
  projetos não é apagado por este marco.

## Alterações de comportamento

As rotas antigas auth/guest, chaves e campanhas deixam de existir no servidor.
M0 não é uma versão de marketing operacional: mostra apenas o estado realmente
verificado. A API operacional usa /api/v1. Remover demonstração e impedir acesso
a handlers inseguros é intencional; dados legados não são removidos.

O .env.example desta entrega descreve somente capacidades implementadas de M0.
O documento de arquitetura completa continua referência para M1 em diante, sem
forçar credenciais de provedores ou criar módulos vazios antes de seu marco.

## Correcoes de transitivas em M0

O lockfile atualiza proxy-addr, PostCSS, Rollup e outras transitivas dentro dos
intervalos suportados. Para o minimatch das ferramentas, ha um override restrito
`minimatch@>=7.0.0 <11.0.1` para 11.0.1, corrigindo GHSA-g3hv-75wg-m249. A linha
5 usada pelo gerador nao e alterada. Esse ajuste afeta ferramentas, nao React ou
Express, e precisa passar lint, geracao, build e testes com npm ci. A consulta npm
registra os avisos conhecidos no momento; nao certifica seguranca da aplicacao.
