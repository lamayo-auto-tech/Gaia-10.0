# GAIA 1.6.0 para Windows: pré-release, NÃO HOMOLOGADA
Data da revisão: 2026-11-19

## Fonte e escopo

Branch: `feature/gaia-windows-160-stripe-20261119`.
Base: `feature/gaia-windows-stripe-checkout-test-20261119` (PR #6, ainda draft).
Todos os versionamentos agora são `1.6.0`: `package.json`,
`client/package.json`, `server/package.json`, `package-lock.json` e
metadados de instalador `desktop/installer.nsi`.

## Stripe e licença

- A conexão Stripe Lamayo Publi está disponível em **TEST** (`livemode=false`).
- GET de produtos/preços TEST retornou **0 registros** (19/11).
- A leitura de configurações do Stripe Tax retornou:
  "Stripe Tax isn't yet supported for your country". Não declarar que
  imposto está configurado, não criar taxas fiscais fictícias e não cobrar
  clientes até definir a obrigação tributária real.
- O checkout Windows e ledger TEST são preparados, mas a integração segura
  de endpoints HTTPS, webhook de assinatura real, renovação, confirmação
  independente e teste E2E não foi comprovada.
- Assinatura de licença Ed25519, prova de dispositivo P-256 e controle de
  revogação foram implementados como módulos de TEST, isolados do premium
  comercial. **Sem servidor de emissão de produção com chave privada e sem
  licença para um cliente validada**. Não incluir chave de assinatura no EXE.

## Build e validação

- GitHub Actions: três últimos workflows com falha em 0 passos, antes de
  executar checkout/npm. Não apresentar como "testes aprovados" nem tentar
  disfarçar o bloqueio com aprovação fictícia.
- Workflow `.github/workflows/windows-stripe-test-candidate.yml` permite
  manual ou PR de 1.6 com `windows-latest` e inclui testes de Stripe e
  assinatura, build, SHA-256 e artifact de avaliação. Não faz deploy Wix.
- `.github/workflows/windows-desktop.yml` deriva o nome do instalador
  a partir do package.json e reconhece a branch de candidate.
- `scripts/windows/homologar-gaia-sem-actions.ps1` aceita build local
  isolado nesta branch, sem usar Vercel. Requer Node 24, npm 11, Python,
  Git e teste real no Windows.
- Build 1.6 .exe, upload de asset e download independente SHA-256:
  **NÃO EXECUTADOS / NÃO CONFIRMADOS**.
- Render: serviços anteriores suspensos por cobrança. Vercel: limite de
  deployments atingido. Não usar nenhum desses provedores nesta rota.

## Separação entre futuro e público

- `website/download-channel.json` ainda aponta para Candidate 1.5.0
  anterior, de avaliação, sem cobrança, e deve continuar preservado.
- O site Wix publicado não deve anunciar GAIA 1.6 como pronto nem enviar
  usuários a um suposto EXE 1.6 sem um binário real, hash, smoke e assinatura.
- Política de release: nenhum merge na `master`, nenhuma substituição de
  Wix e nenhuma liberação de cobranças até que E2E Stripe TEST, webhook,
  emissão/revogação da licença, instalador real e smoke Windows estejam
  comprovados.

## Gate técnico da 1.6

1. Definir preços Stripe mensais BRL e política fiscal em conta TEST.
2. Configurar servidor HTTPS com segredos protegidos, JWT e idempotência;
   publicar webhook com assinatura RAW e conciliação transacional.
3. Validar cartões TEST, pagamento pendente, 3DS, falhas, webhook repetido,
   estorno, contestação e cancelamento.
4. Emitir e validar token assinado com atestação de dispositivo real,
   revogação e renovação.
5. Gerar GAIA 1.6.0 Candidate Windows do SHA final, assinar o binário e
   testar instalação, PostgreSQL, DPAPI, atualização e desinstalação.
6. Publicar EXE e SHA em distribuição com URL estável; testar download
   independente; só então atualizar manifesto e site Wix.

**STATUS: 1.6.0 EM DESENVOLVIMENTO. NÃO É UMA RELEASE COMERCIAL.**


## Alternativa principal quando `windows-latest` estiver bloqueado

O workflow `.github/workflows/windows-160-self-hosted.yml` está no
repositório com **execução manual** e o seletor
`runs-on: [self-hosted, Windows, X64, gaia-build]`. Não faz upload ao Wix,
não usa Vercel nem tenta efetuar cobranças Stripe. Apenas gera EXE TEST,
hash, proveniência e artefato de curta duração no Actions.

Um administrador do repositório deve adicionar um runner Windows próprio
pela interface GitHub **Settings > Actions > Runners > New self-hosted runner**,
selecionar Windows x64 e registrar a label adicional `gaia-build`.
Usar os comandos temporários que o GitHub mostrar para aquele repositório,
nunca salvar o token do runner no código. Depois, abrir Actions e executar
manualmente `GAIA 1.6 Windows self-hosted Candidate (manual)` na branch 1.6.
Atenção: o runner deve ser protegido, atualizado, dedicado ao projeto e não
executar PRs de pessoas não confiáveis; não armazenar chaves privadas de
licenciamento no host de compilação.

Alternativa sem configurar runner: executar a homologação local, usando
a branch 1.6 e `scripts/windows/homologar-gaia-sem-actions.ps1`
com `-BuildFromSource -AllowUnsignedCandidate` (Node 24/npm 11, Python 3.13,
Git e Windows 10/11). Não equivale a assinatura Authenticode ou release
comercial.

A execução `44602881165` do GitHub-hosted Windows foi tentada
e reexecutada uma vez: **duas falhas com zero passos executados**.
Isto é um bloqueio de runner/conta anterior aos testes; acesso Enterprise
não remove automaticamente a restrição. Por enquanto, não existe artefato
1.6.0 extraível do Actions.
