# GAIA 1.6 Windows | retirada do checkout legado e migração para Stripe

Data: 19/11/2026. Branch: `feature/gaia-windows-160-stripe-20261119`.
PR: https://github.com/keday49c/Gaia-10.0/pull/7 (DRAFT).
**Estado: código em revisão. NÃO É UMA VERSÃO COMERCIAL NEM UM EXE PUBLICADO.**

## Remoções efetivas da interface e do checkout do GAIA 1.6

- `client/src/App.tsx`: eliminada a instrução do provedor antigo e
  a consulta automática de pedidos legados no startup.
- `client/src/features/PlanBenefits.tsx`: retirada a interface de compra
  antiga; planos mensais apontam exclusivamente ao Stripe. O botão só
  seleciona plano e não cria cobrança por si só.
- `client/src/features/Billing.tsx`: retiradas instruções antigas.
- `client/src/features/StripeWindowsCheckout.tsx`: contratação na seção
  `#gaia-stripe-checkout`, por módulo de sessão separado.
- `client/src/features/stripeWindowsSession.ts`: autenticação e
  transporte limitados a caminhos `/v1/stripe/`; nunca chama a antiga
  API de criação de cobranças. Requer configuração de backend aprovada.
- `desktop/checkout-url.mjs` e `desktop/main.mjs`: removida a
  allowlist de checkout do provedor anterior; o Electron aceita somente
  `https://checkout.stripe.com/c/pay/...` no navegador externo.
- Excluídos do HEAD da branch: `CommerceAccount.tsx`,
  `GuestWalletCheckout.tsx`, `PicPayPixInfo.tsx`,
  `guestWalletSession.ts`, teste do checkout antigo e suíte de
  produção antiga específica da interface.
- `desktop/build.mjs`: removeu o preview que apontava para o gateway
  antigo e bloqueia explicitamente a tentativa de habilitá-lo.
  Checkout Stripe e Premium comercial são `false` por padrão.
- Criados `tests/functional/windows-stripe-only-retirement.test.mjs`
  e `tests/desktop/stripe-checkout-url.test.mjs`; testes de interface,
  CSP e pré-build atualizados para as novas regras.

A árvore histórica do GitHub e módulos de backend de compras antigas,
migrações e testes retrospectivos **ainda existem no repositório** para
revisão, segurança e rastreabilidade. Eles não devem ser religados no
executável 1.6. A retirada integral desse código legado do backend não
foi homologada e não deve ser confundida com a retirada da interface.

## Histórico financeiro: não apagar

Consulta do banco Supabase GAIA-Licensing-Sandbox após as alterações:
**4** pedidos da carteira legada, **3** com `status=uncertain` e **1**
`status=expired`. Não houve autorização para destruir evidência de
pagamentos, disputas ou faturas, e o tratamento contábil exige
conciliação antes de arquivar/desativar definitivamente endpoints
históricos. Nenhum registro financeiro foi apagado.

## Stripe LIVE ainda não disponível para venda

Conector disponível: Lamayo Publi somente em `livemode=false` (TEST).
Em consulta anterior os produtos e Prices TEST estavam vazios. A criação
de produtos/preços demanda confirmar se o estabelecimento recolhe
imposto via Stripe Tax ou não; a configuração tributária não pode ser
adivinhada. Cobrança em produção exige acesso live, assinatura
de contrato, políticas aprovadas, webhook assinado em produção, rotas
autenticadas e gateway de licenças. Nada disso foi validado como E2E.
Não criar assinatura em modo live sem cumprir essas condições.

As três funções de Stripe no Supabase Sandbox estão implantadas,
mas fechadas por flags/segredos. Não equivalem a um checkout utilizável.

## Windows 1.6 sem Vercel

- Workflow GitHub Actions / GitHub Enterprise
  `.github/workflows/windows-160-self-hosted.yml` depende de um runner
  Windows x64 com label `gaia-build`. O job consultado segue em fila.
- Jobs GitHub-hosted falham com **zero steps executados**, antes de
  qualquer check de código. Não é resultado de teste funcional.
- Novo wrapper local `scripts/windows/compilar-gaia-1.6.ps1`
  chama `homologar-gaia-sem-actions.ps1` em Windows 10/11 com
  Node 24, npm 11 e Python, sem admin. Exige branch limpa, build
  reproduzível, smoke, hash e copia o EXE de avaliação com manifesto
  para `artifacts/windows-1.6`. Não publica venda.

**Nenhuma compilação EXE 1.6 foi feita ou validada nesta sessão**.
O ambiente de execução disponível é Linux com Node 22, sem Windows,
PowerShell, Wine ou NSIS. Não fabricar links de download ou hashes.

## Publicação Wix confirmada

O site oficial recebeu as versões completas de:
`baixar.html`, `pagamentos.html`, `release.json`,
`download-channel.json` e `upcoming-release.json`.

`upcoming-release.json` descreve a 1.6 como **não compilada**.
O download de avaliação **1.5.0** continua com seu hash verificado
e uso comercial desabilitado. Não substituir por `.exe` inexistente.
Site: https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/baixar.html

## Próximos gates obrigatórios

1. Confirmar tratamento tributário e cadastrar os três Prices
   recorrentes no Stripe TEST; integrar API segura com JWT e tenant.
2. Registrar webhook TEST com segredo privado e validar evento
   assinado/duplicado, invoice paid, falhas, cancelamento, estorno,
   disputa e revogação, sem aceitar redirects como evidência.
3. Concluir desafio P-256, atestado de dispositivo, emissão Ed25519
   usando chave privada exclusiva do servidor e validação online
   da licença. Depois repetir o mesmo em modo live autorizado.
4. Liberar runner GitHub Windows ou executar o script local na
   máquina Windows do projeto. Executar testes e smoke reais.
5. Assinar o instalador (Authenticode), publicar asset verificável
   com SHA-256 e URL pública e somente então atualizar Wix para 1.6.
