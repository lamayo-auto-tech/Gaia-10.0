# GAIA Windows Stripe TEST | Runbook sem Vercel (19/11/2026)

## Entrega efetivamente realizada

- GitHub: PR #6 em DRAFT (branch `feature/gaia-windows-stripe-checkout-test-20261119`).
- Supabase: migrações aditivas TEST aplicadas em `GAIA-Licensing-Sandbox`:
  `gaia_windows_stripe_subscriptions_test_20261119` e
  `gaia_windows_stripe_device_license_test_20261119`.
- Stripe: conta Lamayo Publi acessível ao conector com `livemode=false`.
  Consultas TEST GET Prices e GET Products concluídas; **0 preços e 0 produtos**.
  Isso demonstra acesso TEST, mas não significa checkout de teste aprovado.
- Código: checkout mensal, ledger e reconciliação, emissão assinada
  TEST Ed25519, validação offline com pinagem e *guard* de revogação online,
  desafio P-256 de uso único vinculado a invoice/tenant/device e testes.
- Segredos ausentes: `STRIPE_TEST_SECRET_KEY`,
  `STRIPE_TEST_WEBHOOK_SECRET` e chave privada Ed25519 do emissor:
  configurar somente no servidor, nunca no repo, CI de PR ou EXE.
- A emissão assinada é uma implementação **TEST-only sem rota de produção**;
  não existe token comercial emitido para um cliente nesta etapa. Sem
  assinatura Authenticode, sem certificação de hardware e sem cobrança real.

## Dois caminhos de build Windows sem Vercel

### A. GitHub Actions / GitHub Enterprise

O repositório já tem `.github/workflows/windows-desktop.yml` com
`workflow_dispatch`. Esta branch ajusta o canal Candidate e força as
flags Stripe desligadas. Também existe
`.github/workflows/windows-stripe-test-candidate.yml` de uso manual
que exige regressões Stripe, hash/proveniência e gera um artifact de avaliação;
se esse workflow ainda não estiver na branch padrão, o menu de execução manual
poderá não exibi-lo. Use o workflow **Windows desktop installer** já
presente na branch padrão, selecione a branch TEST e execute.

**Bloqueio constatado na sessão**: Actions GAIA checks / licensing / web
falharam com **zero steps**, antes de executar Node/Windows. Não presumir que
os testes reprovaram. Administrador deve verificar configurações de Actions,
runners, budgets e billing da conta/enterprise. Não é necessário modificar
code para consertar um runner não alocado. Documentação:
https://docs.github.com/en/enterprise-cloud@latest/actions/how-tos/troubleshoot-workflows

Quando o runner voltar: Node 24/npm 11, `npm ci`, `npm run check`,
`npm run test:functional`, `npm run desktop:test`, `npm run desktop:build`
e smoke Windows. Baixar o artifact de CI e conferir SHA-256 do build JSON.
**Não** publicar o artifact de teste como produto comercial.

### B. Windows local sem GitHub Actions / Vercel / Render

No computador Windows 10/11 com Git, Node 24, npm 11 e Python 3.13,
fazer checkout da branch e usar o script já existente, agora aceitando
a nova branch:

```powershell
git clone https://github.com/keday49c/Gaia-10.0.git
cd Gaia-10.0
git checkout feature/gaia-windows-stripe-checkout-test-20261119
powershell -NoProfile -File .\scripts\windows\homologar-gaia-sem-actions.ps1 -BuildFromSource -AllowUnsignedCandidate
```

**Atenção**: este comando exige fonte limpa, dependências e acesso ao
repositório privado, e cria uma instalação **Candidate de teste isolada**.
Não executar sobre o perfil estável nem sobre um instalador em uso. O
script calcula hash, valida proveniência, preserva dados e imprime
`GAIA_WINDOWS_LOCAL_CANDIDATE_SMOKE_PASS` somente após smoke Windows.
A flag `-AllowUnsignedCandidate` não torna o arquivo confiável ou comercial.

Se o build passar e for aprovado, o EXE poderá ser distribuído por
GitHub Release **após** anexar o arquivo binário verificável e
verificar seu SHA-256 pelo download público, ou por hospedagem de
downloads adequada que aceite arquivos desse tamanho. O conector GitHub
disponível nesta sessão não oferece upload direto de asset binário de Release.

## Aceite do pagamento TEST e da licença

1. Configurar o produto e preço mensal de teste para Starter (3990 centavos),
   Pro (7990) e Studio (15990), com intervalo mensal e moeda BRL, após
   confirmar tratamento tributário e termos.
2. Implementar a API Supabase HTTPS autenticada para reservar pedidos,
   checkout Stripe TEST, webhook com assinatura RAW e worker de conciliação.
   Os contratos versionados não correspondem a endpoints publicados.
3. Teste com cartões Stripe TEST, 3DS, pending, paid, failure, replay,
   canceled, refund e dispute, verificando consulta independente do provedor.
4. Reconciliar um recibo TEST em Postgres e emitir desafio P-256 apenas
   para dispositivo cadastrado com atestado de hardware revisado.
5. Assinar licença Ed25519 no servidor com chave privada em secret manager,
   nunca no EXE; pinagem da chave pública na distribuição revisada.
6. Validar expiração, dispositivo, tenant e revogação online. O verificador
   offline retorna `tier=free` até a checagem online: **não autoriza Premium**.
   Teste de chave efêmera e claims sintéticos não é licença para cliente.
7. Compilar binário final **do SHA revisado**, instalar num Windows real,
   verificar DB/DPAPI, hash e assinatura Authenticode. Só depois atualizar
   manifesto e publicar download no site Wix preservando sua URL.

## Status de produção

**NO-GO**. O Wix mantém o Candidate 1.5 antigo, sem Stripe operacional;
nenhuma publicação de EXE final foi realizada. Render encontrado no
workspace, mas suspenso por billing; Vercel bloqueado por quota.
