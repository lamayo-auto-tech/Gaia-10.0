# Continuação atual — relatórios nativos, schema0016

Validação desta continuação:182 funcionais completos sob cobertura,14 desktop Linux e13 unidade/contrato aprovados; nenhum falho/pulado/cancelado.

O código posterior ao instalador1.3.1 está na branch `feature/gaia-0.7-reconstrucao`, no mesmo checkout `/workspace/Gaia-10.0`. [Escopo e bloqueios](ads/REPORTING-NATIVO.md) · [Validação](ads/VALIDACAO-REPORTING-NATIVO.json). Os comandos de instalação congelada e testes sequenciais abaixo permanecem válidos; o produto agora usa schema0016. Não executar o migrador Docker M0 em banco nativo.

A rede ativa continua revisão1 sem os seis domínios documentais do rascunho: `advertising.amazon.com`, `developer.spotify.com`, `developers.pinterest.com`, `developers.snap.com`, `learn.microsoft.com`, `business-api.tiktok.com`. O rascunho não aplica a política nem publica o ambiente; isso depende dos controles da plataforma. A restauração em nova tarefa continua sem verificação independente.

Em redes com DNS administrado por proxy, downloads de relatórios podem usar `GAIA_REPORT_DOWNLOAD_HOSTS` (lista de hostnames exatos de armazenamento oficial). O proxy precisa resolver e filtrar destinos privados; TLS, limites e recusa de redirects permanecem ativos. Não usar wildcards nem adicionar hosts automaticamente de respostas externas. Sem esse opt-in, o download resolve e fixa IP público, com DNS limitado a5s. O transporte real foi verificado por download HTTPS de documento oficial Microsoft em `raw.githubusercontent.com`, com hash idêntico; esse host foi usado somente no comando de verificação, não salvo como configuração de produção. Isso não homologa relatórios de uma conta Ads real.

---

# Validação atual1.3.1

171 funcionais completos,14 desktop Linux e13 unidade/contrato passaram;96,59% linhas/84,90% ramos. [Validação](ads/VALIDACAO-1.3.1.json) e [instalador1.3.1](installer-gaia-1.3.1.json). Rascunho de instalação/startup e repositório atualizado para a branch de desenvolvimento; ainda requer publicação pela plataforma. Nova tarefa/restauração do snapshot, Windows e Ads reais não foram validados. O deploy público não foi realizado.

# Retomada nativa — GAIA1.3.1

Checkout recuperado da branch obrigatória `feature/gaia-0.7-reconstrucao` no checkpoint3b01913. Não reconstruir da master nem criar worktrees. Configuração antiga da master foi substituída no rascunho por instalação congelada `npm ci`, preparação de runtimes com digest e testes nativos sequenciais. Os dados anteriores em `/workspace/gaia-env` foram preservados e não pertencem ao schema do produto.

Node24/npm11, Python3 e Chromium fornecidos pela imagem. Na raiz:

```sh
export npm_config_cache=/workspace/.npm-cache
npm ci --no-audit --no-fund
npm run functional:prepare
npm run check
npm run format:check
CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:functional
npm run desktop:test
CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:coverage
```

Os runners usam PostgreSQL15/schema0015 e API compilada em diretórios descartáveis próprios, sem credenciais Ads reais. Cada um inicia/encerra seus serviços; nenhum processo depende do snapshot. Não instalar/extrair/buildar enquanto os testes usam `dist`/runtimes. Produção desktop exige armazenamento seguro Electron/DPAPI; o secretStore de fixture não é configuração de deploy.

Os portais developer.spotify.com, advertising.amazon.com, learn.microsoft.com, developers.snap.com e developers.pinterest.com foram salvos na política restrita do rascunho; as conexões novas ainda retornaram CONNECT403 em13/11/2026. É necessário aplicar as configurações pela plataforma antes de revalidar. Nenhuma identidade cloud está configurada no manifesto desta máquina. O destino do deploy não foi informado. As ferramentas desta sessão salvam rascunhos; não publicam o snapshot.

O escopo parcial e as pendências dos sete publicadores estão em [ENTREGA-1.3.1](ads/ENTREGA-1.3.1.md). Resultados e instalador novos só devem ser anunciados após validação própria. Os resultados abaixo são históricos.

---

# Ambiente atualizado — GAIA 1.3.0

Workflow nativo validado com schema0014:13 unidade/contrato,120 funcionais,14 desktop Linux e117 na seleção de cobertura passaram. Cobertura97,83% linhas/84,10% ramos. Oito casos relacionados aos runners portáveis passaram novamente. [Instalador verificado](installer-gaia-1.3.0.json). Execução Windows, assinatura, contas Ads reais e laboratório Docker M0/HTTPS não foram homologados nesta entrega.

Para builds nesta máquina, defina o cache em cada shell: `npm_config_cache=/workspace/.npm-cache npm run desktop:build`. O cache padrão fora do workspace não está disponível; não desative verificações de integridade ou TLS para contornar a falha. Testes e builds devem executar sequencialmente.

Mantenha `git lfs install --local --skip-repo`; confira que o blob no índice é pointer pequeno antes de lê-lo. A1.3.0 teve upload e fetch LFS em armazenamento vazio, com tamanho e SHA-256 iguais. O inspetor NSIS completo25.01 e seu binário foram comparados ao arquivo oficial com digest fixado.

O inventário de três redes e a operação-pai inicial estão nesta versão; sete publicadores completos, demais redes/adoção e execução nativa independente por destino continuam pendentes. Os cinco domínios documentais estão no rascunho da nuvem, mas a última política observada revisão1 não os aplicava. Salvar configuração não publica o ambiente; nova tarefa/restauração não foi validada.

---

# Histórico do ambiente e das versões anteriores

# Snapshot preparado para GAIA 1.2.0

O workflow nativo desta sessão foi validado com schema `0012`: 13 testes unidade/contrato, 108 funcionais, 14 desktop e seleção de cobertura de 105 testes aprovados. O executável e sua origem estão no [manifesto 1.2.0](installer-gaia-1.2.0.json). O laboratório Docker M0/HTTPS e execução Windows não foram revalidados nesta fatia.

Antes de adicionar binários, ative os filtros no checkout com `git lfs install --local --skip-repo`; confira o tamanho do blob no índice antes de lê-lo. O arquivo deve ser pointer LFS pequeno, com OID e tamanho corretos. Faça upload explícito e baixe em armazenamento novo para conferir SHA-256. Esta sessão executou esses passos para 1.2.0.

A inspeção NSIS usou o 7-Zip completo 25.01 (o `7za` reduzido do pacote de build não abre NSIS). Fonte oficial e digest verificado constam do manifesto; ferramenta retida em `/workspace/.tools/7zip-25.01/7zz`. Nenhuma verificação TLS, de pacote ou de checksum foi desativada.

As instruções de instalação/startup e commit do checkout devem ser revisadas e publicadas nas configurações do ambiente. Scripts salvos não publicam o snapshot nem comprovam restauração em nova tarefa.

---

# Ambiente atual — desenvolvimento nativo (12/11/2026)

Checkout: `/workspace/Gaia-10.0`, branch `feature/gaia-0.7-reconstrucao`. Use este checkout isolado, preserve dados e alterações e não crie worktrees. Node 24.22.1/npm 11.9.0 e Chromium `/usr/bin/chromium` já estão disponíveis na imagem desta sessão.

Instalação executada com sucesso, sem alterar o lockfile:

```sh
cd /workspace/Gaia-10.0
export npm_config_cache=/workspace/.npm-cache
npm ci --no-audit --no-fund
npm run functional:prepare
npm run build
```

A preparação confirmou os checksums dos runtimes. O cache gravável evita a falha de acesso ao cache padrão. Não desative TLS nem a integridade do npm. A instalação precisa de `registry.npmjs.org` e dos destinos fixados em `desktop/prepare.mjs`; nenhum segredo Ads é necessário para testes locais.

O workflow desta fatia é a composição nativa por testes: PostgreSQL, API compilada e Chromium são iniciados em diretórios temporários e encerrados pelos próprios runners. Nenhum servidor de produção ou fixture de segurança fica rodando após o teste. Não execute build/extração/instalação em paralelo com estes testes:

```sh
npm run check
CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node --test --test-concurrency=1 tests/functional/dashboard.test.mjs tests/functional/destinations.test.mjs
npm run format:check
```

As instruções completas de `install_script` e `start_skill` foram salvas no rascunho da plataforma com confirmação. O usuário deve revisar/salvar as configurações e publicar o ambiente para reutilização. Publicação e restauração em uma tarefa nova não foram verificadas. Processos não sobrevivem ao snapshot; os runners iniciam suas dependências novamente.

O laboratório Docker M0 é opcional para esta fatia e não foi preparado/validado nesta sessão. Os resultados abaixo são históricos, não validação do ambiente atual. Não use o migrador M0 em banco do produto. Métricas unificadas, novos publicadores e homologação externa seguem pendentes.

---

> Atualização 1.1.0: o produto nativo agora usa schema `0011`; as verificações históricas abaixo descrevem o baseline indicado. As novas conexões e os limites estão em [CONEXOES-1.1.0.md](ads/CONEXOES-1.1.0.md).

# Ambiente de desenvolvimento na nuvem

Use o checkout isolado existente em `/workspace/Gaia-10.0`, na branch de trabalho. Preserve alterações locais e não crie worktrees. Leia `AGENTS.md` e, antes de migrações ou recuperação, `docs/operations.md`. Os scripts abaixo registram no GitHub os passos de instalação e inicialização; os dados privados continuam locais.

## Instalar e iniciar

O ambiente validado oferece Node 24.22.1, npm 11.9.0, Python 3, Docker Compose e Chromium em `/usr/bin/chromium`. Na raiz do checkout:

```sh
bash scripts/cloud-install.sh
bash scripts/cloud-start.sh
```

O instalador usa `npm ci` com o lockfile congelado e cache gravável em `/workspace/.npm-cache`. A preparação verifica os checksums fixados do PostgreSQL 15.19, ferramentas de backup, Electron e NSIS, compila a aplicação e as imagens Docker. Os componentes baixados e os builds ficam em caminhos ignorados. Os serviços precisam ser iniciados novamente após a restauração de uma máquina.

`cloud-start.sh` inicia o laboratório M0 e verifica, por HTTPS, a interface compilada e a prontidão real do PostgreSQL. Usa a CA local somente no processo de verificação, sem alterar a confiança global. A configuração privada já existente é preservada. Para parar esse laboratório, execute `npm run local:down`, mantendo seus volumes.

O laboratório M0 usa schema `0001`; o produto desktop usa sua composição nativa e schema `0010`. Use os testes nativos para desenvolver os fluxos completos do produto. Não execute o migrador M0 em um banco do produto.

## Validar

```sh
export npm_config_cache=/workspace/.npm-cache
npm run check
npm run format:check
CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:functional
npm run desktop:test
CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:stack
```

Os testes funcionais iniciam PostgreSQL 15 e a aplicação compilada em diretórios temporários próprios. Não execute instalação, build ou extração de runtimes enquanto esses testes estiverem ativos. O produto exige armazenamento seguro de segredos; o `secretStore` das fixtures pertence somente aos testes. Nenhuma credencial de provedor externo é necessária para essas suítes.

`test:stack` inicia a composição isolada `gaia-m0-test` e importa a CA `GAIA M0 test` nas lojas NSS do Chromium. Nesta sessão, o usuário autorizou explicitamente essa CA. A execução E2E precisou de um executor com acesso normal de leitura e escrita à loja NSS, usando `sandbox_permissions="require_escalated"`: no sandbox de arquivos somente leitura, o Chromium não conseguia inicializar a loja de confiança. A validação TLS permaneceu ativa. Preserve o alias e o certificado existentes; o script recusa substituir um alias por outra CA. Uma máquina com outra CA precisa de avaliação própria dessa confiança.

Após os testes, pare somente a composição de teste, preservando os volumes:

```sh
docker compose --project-name gaia-m0-test --env-file .local/test.env \
  -f compose.yaml -f tests/compose.override.yaml stop
```

## Evidência registrada

No baseline `bb0a21f71710b7c8247d5fa23b50b4221b116b32`, em Linux:

| Verificação                           | Resultado                                                                                             |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `npm run check`                       | Contratos, tipos, lint, 12 testes, build e verificação de simulação passaram                          |
| `npm run format:check`                | Passou                                                                                                |
| `npm run test:functional`             | 78 testes passaram, incluindo Chromium, persistência, recuperação e carga curta padrão de 30 segundos |
| `npm run desktop:test`                | 14 testes passaram                                                                                    |
| Integração da imagem Docker           | 8 testes passaram                                                                                     |
| E2E HTTPS M0                          | 3 testes passaram: diagnóstico real, interrupção/recuperação do banco e erros HTTP tipados            |
| Scripts de instalação e inicialização | Executados com sucesso; startup repetido preservou dados                                              |

As suítes concluídas não tiveram falhas ou testes pulados. O ensaio curto desta configuração não substitui o ensaio histórico de 30 minutos. Esses resultados descrevem o baseline; a nova versão deve registrar sua própria validação e proveniência de build.

Não foram commitados certificados, lojas NSS, credenciais, bancos, backups ou relatórios brutos locais. As tentativas de leitura e gravação do rascunho da plataforma retornaram `INVALID_ARGUMENT`; seu salvamento e a publicação do ambiente continuam sem confirmação. Os scripts versionados preservam as instruções no GitHub independentemente desse rascunho. A restauração em uma nova tarefa não foi validada.

## Versão solicitada

Nome solicitado: **Versão Final 1**. Identificador de pacote: `1.0.0-final.1`; arquivo publicado: `executavel-versao-final-1.exe`. O commit de origem, checksum e confirmação de download remoto estão em [installer-versao-final-1.json](installer-versao-final-1.json). O check completo passou também após a atualização de versão; o instalador foi compilado com sucesso a partir do checkpoint `8569e4f`. O nome da entrega não representa homologação do produto: execução, instalação e atualização no Windows, assinatura e provedores reais continuam pendentes de evidência própria. As limitações funcionais da reconstrução estão em `docs/retomada/MATRIZ-0.7.md`.
