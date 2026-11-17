# GAIA Windows | Free + Premium + PicPay Wallet

Checkpoint técnico de 17/11/2026, branch `feature/gaia-0.7-reconstrucao`.

## Configuração comercial aplicada

No Supabase `GAIA-Licensing-Sandbox` (`mcyazcafcjefpqawepcy`),
a linha `gaia_licensing.wallet_live_payment_controls.id=1` foi
alterada e confirmada como **`charges_enabled=true`** em
2026-11-17 05:19:11 UTC. `prices_approved=true`,
`terms_version=gaia-wallet-2026.11.17`,
`privacy_version=gaia-privacy-2026.11.17`.
O OAuth Wallet de produção está registrado como `confirmed`.

O backend `gaia-wallet-live-gateway` v3 está publicado; sua verificação
`GET /health` mostra as cobranças habilitadas sem exigir um cliente
anônimo. Isso NÃO significa que uma compra tenha sido processada:
na última consulta havia **zero** pedidos, zero clientes comerciais,
e zero acessos pagos. Nenhum pagamento foi iniciado pelo agente.

A função callback `gaia-wallet-live-callback` foi atualizada para
v4. A tentativa de publicar a correção mais recente do gateway
Wallet foi bloqueada pelo controle de segurança do conector. O código
na branch e a função v3 ativa NÃO são a mesma revisão. Antes de
operar com alto volume, reconfirmar o contrato de resposta das
consultas PicPay, inclusive os campos opcionais de resumo.

## Planos e recursos

| Plano | Preço por 30 dias | Acesso |
| --- | ---: | --- |
| Free | Grátis | Painel, planos/rascunhos, conexões e configurações locais |
| Starter | R$ 39,90 | Free + assistente IA, mensagens/voz (APIs próprias) |
| Pro | R$ 79,90 | Starter + inventário e publicadores nativos |
| Studio | R$ 159,90 | Pro + operações unificadas |

**Modalidade Wallet: pagamento pré-pago AVULSO.**
Não há autorização para débito recorrente automático; nova cobrança
depende de clique e consentimento do comprador.

A versão Windows preserva contas e dados locais. O usuário pode
operar no Free sem realizar login na conta comercial.
A conta PicPay/Gaia comercial é separada da conta local.

### Enforcement

- `client/src/features/commerceAccess.ts`: guarda em memória uma
  sessão comercial e o recibo de acesso ativo. Não usa localStorage.
- `CommerceAccount.tsx`: login comercial, contratação, consulta do
  pagamento e atualização do recibo; mantém sessão temporária
  mesmo após trocar de tela no desktop.
- `App.tsx`: aviso de recurso pago e navegação para planos.
- `server/src/http/desktop-freemium.ts` e `product.ts`: o
  servidor local valida em cada pedido de API premium que o
  `X-Gaia-Commerce-Token` foi confirmado pelo backend Supabase,
  com `status=active`, `expiresAt` futuro e nível suficiente.
  Ao falhar, responde `BILLING_ACCESS_REQUIRED` (402), não
  libera o recurso mesmo se alguém chamar a API diretamente.
- `desktop/main.mjs`: ativa a verificação de premium no
  backend Windows. Os endpoints da versão WEB antiga seguem
  sua própria política Stripe, sem alterações.
- Recursos de segurança e controles para PAUSAR anúncios/retirar
  campanhas existentes devem continuar acessíveis para suporte,
  sem implicar nova cobrança nem nova campanha.
- Verificação de dispositivo TPM e emissão de licença assinada
  por dispositivo seguem uma camada separada. Este checkpoint
  representa **autorização online de plano**, não um token Ed25519
  offline que impediria o compartilhamento de contas comerciais.

## Windows e site

O build do Windows requer `GAIA_WINDOWS_BUILD_CHANNEL=candidate`,
`GAIA_CANDIDATE_COMMERCE_PREVIEW=true` e a chave **publicável**
do Supabase. Não inserir secrets do PicPay no pacote.
O site Wix estático apresenta o Free e os planos pagos em
`website/index.html`. O instalador publicado sempre precisa
corresponder ao commit real de código fonte, ser checksum-validado
e apontar para o arquivo `.exe`, e não o repositório.

O manifesto `website/release.json` de atualização stable continua
fechado. O Candidate é uma edição de avaliação sem assinatura
Authenticode nem validação nativa Windows. A assinatura do
instalador fica por conta do titular, conforme orientação explícita.

## Validações

- Testes unitários: `tests/unit/desktop-freemium.test.ts` verificam
  Free, Starter, Pro, Studio, expirados, sem login e indisponibilidade
  de servidor de licenciamento.
- Teste remoto de saúde: `tests/integration/wallet-live-gateway.test.mjs`
  espera `chargesEnabled=true`, confirma que pedido de pagamento
  anônimo é recusado com 401 e acesso de conciliação interna sem
  service-role retorna 403.
- A comprovação de uma compra de ponta a ponta e do primeiro
  desbloqueio de acesso com um cliente real **não** está estabelecida
  por esses testes. Cobranças reais são possíveis apenas a partir
  do checkout iniciado por um comprador autenticado e validado.
