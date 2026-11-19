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
