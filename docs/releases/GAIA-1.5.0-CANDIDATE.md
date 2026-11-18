# GAIA Windows 1.5.0 Candidate | 18/11/2026

**Canal:** desenvolvimento / avaliação Windows 10 e 11 x64, sem cobrança.
**Não é release comercial e não substitui o instalador estável.**

## Executável e integridade

- **Arquivo:** `gaia-1.5.0-candidate-82246100864e-windows-x64.exe`
- **Download HTTPS:** https://gaia-1-5-candidate-installer.onrender.com/gaia-1.5.0-candidate-82246100864e-windows-x64.exe
- **Página de distribuição:** https://gaia-1-5-candidate-installer.onrender.com/
- **Manifesto:** https://gaia-1-5-candidate-installer.onrender.com/candidate.json
- **SHA-256:** `d7b8525c63579f57bee86ed9a08c72982f8415e170ae0a9082cf2c58fdaeac9a`
- **Tamanho:** 156886767 bytes
- **Commit-fonte EXATO do binário:** `82246100864ec5fb1de3e91916e941a762ec24d0`
- **Compilação:** Render `dep-dbul314ipgvc7398og80`; canal `GAIA_WINDOWS_BUILD_CHANNEL=candidate`; compilação cruzada Linux com Electron 45.2.3, NSIS, PostgreSQL 15 embarcado e Node 24.
- **Prova independente de distribuição:** Vercel Sandbox baixou o EXE inteiro via HTTPS e verificou `sha256sum`, `wc -c` e identificação de PE/NSIS, todos correspondentes aos logs do Render e ao `candidate.json`.

## O que foi verificado

- 30 testes de proteção de empacotamento concluídos.
- `contracts:check`, `type-check`, 48 testes oficiais de unidade/contrato (48 PASS, 0 FAIL) no build Render.
- Compilação server/client concluída; NSIS gerou instalador Windows real.
- Hash SHA-256 e tamanho confirmados em download externo de arquivo completo.
- Site oficial Wix atualizado e disponibilizando o link de avaliação; `website/candidate-release.json` e `website/upcoming-release.json` refletem o binário verdadeiro.
- Código do projeto atualizado para `1.5.0` em app, workspaces, lockfile, metadados NSIS e processo de build.

## O que NÃO foi verificado

- **Windows nativo:** o binário não foi executado e testado nativamente em Windows 10/11 nesta execução. O runner Windows do GitHub Actions segue sem iniciar qualquer step. Instalação, inicialização com PostgreSQL local, DPAPI e atualização ainda aguardam validação do usuário/testes CI nativos.
- **Assinatura digital:** sem Authenticode; Windows pode exigir advertência de confiança. Não afirmar assinatura ou ausência de alertas.
- **Cobranças:** `GAIA_CANDIDATE_COMMERCE_PREVIEW=false`, `VITE_GAIA_COMMERCE_ENABLED=false`, `GAIA_WALLET_CHECKOUT_ENABLED=false`, `GAIA_WALLET_LICENSE_ENABLED=false`. Não cobrar clientes nem capturar dados financeiros no Candidate.
- **Stripe e Pix:** contratos e ledger novos estão versionados e testados isoladamente, mas sem produção, API e licenças integradas ao executável. A autorização do Stripe no conector ainda exibe somente `livemode=true`, não Stripe TEST.
- **GitHub Release:** binário **não foi anexado** aos assets do GitHub Releases por falta de ação de upload de asset no conector. O código e manifesto de versão estão no repositório; os bytes do EXE estão hospedados no Render por HTTPS e vinculados ao site oficial.

## Segurança de teste no computador

Preferir um Windows de avaliação/VM isolada e manter backup do GAIA antigo. O Candidate usa identidade de instalação separada do canal estável. Não inserir chaves reais, cartões, CPF nem realizar transações financeiras. Conferir o hash SHA-256 baixado com `Get-FileHash -Algorithm SHA256 .\gaia-1.5.0-candidate-82246100864e-windows-x64.exe` no PowerShell.

## Próximo aceite

Validar Windows 10/11 x64 nativo (instalação, PostgreSQL `db_connect`, inicialização, reinício, DPAPI, backup, upgrade, desinstalação), resolver os runners do GitHub Actions, homologar Stripe TEST e Pix PSP, vincular recibo ao emissor real de licença Premium e só depois lançar instalador assinado e comercial.

**Status:** Candidate EXE realmente disponível para download; **NO-GO comercial**.
