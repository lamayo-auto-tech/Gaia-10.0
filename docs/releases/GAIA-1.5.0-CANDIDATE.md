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

## Continuação de homologação sem GitHub Actions (18/11/2026)

Correções aplicadas no PR #3, **após o commit-fonte do EXE Candidate**:
- `desktop/windows-trust.ps1`: a validação de assinatura e arquivo agora usa a versão de `package.json`, não o nome fixo `gaia-1.4.0-windows-x64.exe`.
- `scripts/windows/homologar-gaia-sem-actions.ps1`: passa a reconhecer a branch isolada 1.5 e o manifesto `gaia.public.candidate.v1`, exigir origem Render 1.5.0, verificar SHA-256, versão, commit e URL antes de instalar com consentimento explícito. Não altera instalações estáveis.
- `tests/desktop/windows-15-release-handoff.test.mjs`: **7/7 testes PASS** em Node 24.22.3 em sandbox isolado, cobrindo numeração, arquivo da release, preço/checkout desligado, publicações e script de diagnóstico.
- `website/termos-contratacao.html`: texto PicPay mantido como documento do fluxo **legado**. Aviso explícito de que 1.5 Candidate não efetua pagamentos e Stripe/Pix ainda não podem ser contratados.
- `website/status.html`: instruções de teste e diagnóstico, preservando dados e distinguindo avaliação de lançamento comercial.

### Diagnóstico executável pelo usuário Windows, sem admin e sem acesso ao GitHub

1. Baixe e instale o Candidate 1.5.0 em um computador de avaliação, preferindo backup dos dados antigos.
2. Baixe a fonte do diagnóstico no site: https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/diagnosticar-gaia-1.5.txt
3. Revise o arquivo `.txt` e salve-o como `diagnosticar-gaia-1.5.ps1`. No PowerShell 7 do Windows, execute `pwsh -File .\diagnosticar-gaia-1.5.ps1`.
4. Compartilhe apenas o JSON de diagnóstico, **não** `credentials.dpapi`, banco PostgreSQL, tokens ou arquivos de chaves. O script inicia o aplicativo com perfil temporário e não remove o perfil original.

**Evidência de distribuição:** a ferramenta de deploy Wix informou upload de um `.ps1`, mas GET público deu **HTTP 404**, logo o link foi retirado. A distribuição em `.txt` teve GET público **HTTP 200** em sandbox independente. O conteúdo baixado corresponde à fonte PowerShell original, exceto pela quebra de linha final removida pelo Wix. Hash SHA-256 do texto servido: `8848642a484d8c2dbe9ca79416f006275bc99fe518c4d895bb9caddc80b38237`.

**Bloqueio externo ainda presente:** run Windows https://github.com/keday49c/Gaia-10.0/actions/runs/44265978628 falhou com 0 steps e nenhum runner atribuído. Não há teste Windows nativo executado por esta integração. GH Actions precisa de verificação de cota, faturamento ou política pelo proprietário; a causa exata ainda não foi estabelecida.

**Nota de integridade:** as alterações desta seção referem-se a scripts, documentação e site, **não** foram incorporadas ao EXE já gerado do commit `82246100864ec5fb1de3e91916e941a762ec24d0`. Esse EXE permanece exatamente o mesmo, com SHA-256 original validado; não declarar novo binário ou build 1.5.1.

**Critério de aprovação comercial permanece NO-GO.**
